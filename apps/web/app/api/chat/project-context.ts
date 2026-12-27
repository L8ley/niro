import "server-only"
import { ChatRequestError } from "@/lib/api"
import { decodeProjectFileBytes } from "@/lib/projects/file-bytes"
import type { SupabaseClientType } from "@/lib/supabase/types"
import { decodeTextAttachment } from "@/lib/text-attachments"
import type { UserModelMessage } from "ai"

export async function loadProjectContext({
  supabase,
  projectId,
  userId,
  isPublic,
}: {
  supabase: SupabaseClientType
  projectId: string
  userId: string
  isPublic: boolean
}): Promise<{ instructions: string; reference: UserModelMessage | null }> {
  const [project, files] = await Promise.all([
    supabase
      .from("projects")
      .select("instructions")
      .eq("id", projectId)
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("project_files")
      .select("name, media_type, content")
      .eq("project_id", projectId)
      .order("slot"),
  ])

  if (project.error || files.error) {
    throw new ChatRequestError(
      503,
      "Couldn't load project context. Please try again.",
      { cause: project.error ?? files.error }
    )
  }
  if (!project.data) {
    throw new ChatRequestError(404, "Project not found.")
  }
  const instructions = project.data.instructions.trim()
  if (isPublic && (instructions || files.data.length > 0)) {
    throw new ChatRequestError(
      409,
      "Make this chat private before using project instructions or files."
    )
  }
  if (files.data.length === 0) return { instructions, reference: null }

  const content: Exclude<UserModelMessage["content"], string> = []
  for (const file of files.data) {
    const bytes = decodeProjectFileBytes(file.content)
    if (file.media_type === "application/pdf") {
      content.push({
        type: "file",
        data: bytes,
        mediaType: file.media_type,
        filename: file.name,
      })
      continue
    }
    const text = decodeTextAttachment(bytes, file.media_type)
    if (text === undefined) {
      throw new ChatRequestError(
        422,
        "A project file couldn't be read. Remove it and try again."
      )
    }
    content.push({
      type: "text",
      text: "Project file: " + file.name + "\n" + text,
    })
  }

  return { instructions, reference: { role: "user", content } }
}
