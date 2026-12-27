import {
  CHAT_ATTACHMENTS_BUCKET,
  getStoredFilePath,
  type GENERATED_IMAGE_DIRECTORY,
  type UPLOAD_DIRECTORY,
} from "@/lib/attachment-url"
import { createSupabaseAdmin } from "@/lib/supabase/admin"
import type { SupabaseClientType } from "@/lib/supabase/types"

export const SIGNED_URL_TTL_SECONDS = 600
const DELETE_BATCH_SIZE = 100

type NewChatFile = {
  chatId: string
  userId: string
  directory: typeof UPLOAD_DIRECTORY | typeof GENERATED_IMAGE_DIRECTORY
  extension: string
  name: string
  mediaType: string
  body: Blob | Uint8Array
  sizeBytes: number
}

// Storage accepts a file only while its record is open, and only the service role
// can open one. Upload as the user, so the file belongs to them.
export async function storeChatFile(
  supabase: SupabaseClientType,
  file: NewChatFile
): Promise<string> {
  const bucket = supabase.storage.from(CHAT_ATTACHMENTS_BUCKET)
  const path = `${file.directory}/${crypto.randomUUID()}.${file.extension}`
  const {
    data: { publicUrl },
  } = bucket.getPublicUrl(path)

  const records = createSupabaseAdmin().from("chat_attachments")
  const { error: insertError } = await records.insert({
    chat_id: file.chatId,
    user_id: file.userId,
    file_url: publicUrl,
    file_name: file.name,
    file_type: file.mediaType,
    file_size: file.sizeBytes,
    accepts_file: true,
  })
  if (insertError) {
    throw new Error("Failed to record chat file", { cause: insertError })
  }

  const { error: uploadError } = await bucket.upload(path, file.body, {
    contentType: file.mediaType,
  })
  const { error: storeError } = uploadError
    ? { error: uploadError }
    : await records.update({ accepts_file: false }).eq("file_url", publicUrl)
  if (storeError) {
    // Delete the record first, so nothing can be stored here after the cleanup.
    const { error: recordError } = await records
      .delete()
      .eq("file_url", publicUrl)
    const { error: fileError } = await bucket.remove([path])
    if (recordError || fileError) {
      console.error("Failed to clean up a chat file:", recordError ?? fileError)
    }
    throw new Error("Failed to store chat file", { cause: storeError })
  }

  return publicUrl
}

// Returns null for a file that is missing or belongs to someone else.
export async function signChatFiles(
  supabase: SupabaseClientType,
  paths: string[]
): Promise<(string | null)[]> {
  if (paths.length === 0) return []

  const { data, error } = await supabase.storage
    .from(CHAT_ATTACHMENTS_BUCKET)
    .createSignedUrls(paths, SIGNED_URL_TTL_SECONDS)
  if (error) throw new Error("Failed to sign chat files", { cause: error })
  return data.map(({ signedUrl }) => signedUrl)
}

// Call before deleting the chats, whose records are needed to find the files.
export async function deleteChatFiles(
  supabase: SupabaseClientType,
  scope: { "chats.id": string } | { "chats.project_id": string }
): Promise<void> {
  for (let from = 0; ; from += DELETE_BATCH_SIZE) {
    const { data: files, error } = await supabase
      .from("chat_attachments")
      .select("file_url, chats!inner(id)")
      .match(scope)
      .order("id")
      .range(from, from + DELETE_BATCH_SIZE - 1)
    if (error) throw new Error("Failed to find chat files", { cause: error })

    const paths = files.flatMap(
      ({ file_url }) => getStoredFilePath(file_url) ?? []
    )
    if (paths.length > 0) {
      const { error: removeError } = await supabase.storage
        .from(CHAT_ATTACHMENTS_BUCKET)
        .remove(paths)
      if (removeError) {
        throw new Error("Failed to delete chat files", { cause: removeError })
      }
    }

    if (files.length < DELETE_BATCH_SIZE) return
  }
}
