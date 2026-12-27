import { ChatRequestError } from "@/lib/api"
import { signChatFiles } from "@/lib/attachment-storage"
import {
  CHAT_ATTACHMENTS_BUCKET,
  getStoredFilePath,
} from "@/lib/attachment-url"
import type { SupabaseClientType } from "@/lib/supabase/types"
import { decodeTextAttachment } from "@/lib/text-attachments"
import {
  MAX_FILE_SIZE_BYTES,
  TEXT_ATTACHMENT_FORMATS,
} from "@niro/shared/uploads"
import { isFileUIPart, type FileUIPart, type UIMessage } from "ai"

function isTextAttachment(
  part: UIMessage["parts"][number]
): part is FileUIPart {
  return (
    isFileUIPart(part) &&
    TEXT_ATTACHMENT_FORMATS.some(({ mime }) => mime === part.mediaType)
  )
}

type AttachmentContext = {
  supabase: SupabaseClientType
  chatId: string
  userId: string
  messages: UIMessage[]
}

export async function loadAttachments(
  context: AttachmentContext
): Promise<UIMessage[]> {
  return linkStoredFiles(context.supabase, await inlineTextAttachments(context))
}

// Saved URLs never load, so the model gets short-lived links to images and PDFs.
async function linkStoredFiles(
  supabase: SupabaseClientType,
  messages: UIMessage[]
): Promise<UIMessage[]> {
  const paths = new Set(
    messages.flatMap(({ parts }) =>
      parts.flatMap((part) =>
        isFileUIPart(part) ? (getStoredFilePath(part.url) ?? []) : []
      )
    )
  )
  const signedUrls = await signChatFiles(supabase, [...paths])
  if (signedUrls.includes(null)) {
    throw new ChatRequestError(
      500,
      "Couldn't load an attachment. Please try again."
    )
  }
  const signedUrlByPath = new Map(
    [...paths].map((path, index) => [path, signedUrls[index]])
  )

  return messages.map((message) => ({
    ...message,
    parts: message.parts.map((part) => {
      if (!isFileUIPart(part)) return part
      const signedUrl = signedUrlByPath.get(getStoredFilePath(part.url) ?? "")
      return signedUrl ? { ...part, url: signedUrl } : part
    }),
  }))
}

async function inlineTextAttachments({
  supabase,
  chatId,
  userId,
  messages,
}: AttachmentContext): Promise<UIMessage[]> {
  const files = messages.flatMap((message) =>
    message.role === "user" ? message.parts.filter(isTextAttachment) : []
  )
  if (files.length === 0) return messages

  const requestedFiles = new Map(files.map((file) => [file.url, file]))
  const urls = [...requestedFiles.keys()]
  const invalidAttachment = () =>
    new ChatRequestError(400, "This attachment does not belong to this chat.")

  const { data, error } = await supabase
    .from("chat_attachments")
    .select("file_url, file_name, file_type")
    .eq("chat_id", chatId)
    .eq("user_id", userId)
    .in("file_url", urls)

  if (error) {
    throw new ChatRequestError(
      500,
      "Couldn't load chat attachments. Please try again.",
      {
        cause: error,
      }
    )
  }

  const attachments = new Map(data.map((file) => [file.file_url, file]))
  const ownedFiles = [...requestedFiles.values()].map(({ url, mediaType }) => {
    const path = getStoredFilePath(url)
    const attachment = attachments.get(url)
    if (!path || !attachment || attachment.file_type !== mediaType)
      throw invalidAttachment()
    return { url, path, mediaType, filename: attachment.file_name ?? path }
  })

  const bucket = supabase.storage.from(CHAT_ATTACHMENTS_BUCKET)
  const textByUrl = new Map(
    await Promise.all(
      ownedFiles.map(async ({ url, path, mediaType, filename }) => {
        const { data: stored, error: downloadError } =
          await bucket.download(path)
        if (downloadError) {
          throw new ChatRequestError(
            500,
            "Couldn't load an attachment. Please try again.",
            {
              cause: downloadError,
            }
          )
        }
        const bytes = new Uint8Array(await stored.arrayBuffer())
        if (bytes.length > MAX_FILE_SIZE_BYTES) {
          throw new ChatRequestError(
            500,
            "An attachment exceeds the file size limit."
          )
        }
        const text = decodeTextAttachment(bytes, mediaType)
        if (text === undefined) {
          throw new ChatRequestError(
            500,
            "An attachment couldn't be read as text."
          )
        }
        return [
          url,
          { type: "text", text: "Attachment: " + filename + "\n" + text },
        ] as const
      })
    )
  )

  return messages.map((message) => {
    if (message.role !== "user") return message
    return {
      ...message,
      parts: message.parts.map((part) =>
        isTextAttachment(part) ? (textByUrl.get(part.url) ?? part) : part
      ),
    }
  })
}
