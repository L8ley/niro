import { extname } from "node:path"
import { UsageLimitError } from "@/lib/api"
import { storeChatFile } from "@/lib/attachment-storage"
import { UPLOAD_DIRECTORY } from "@/lib/attachment-url"
import { authenticateRequest } from "@/lib/auth/authenticate-request"
import { DAILY_FILE_LIMIT_REACHED } from "@/lib/daily-usage"
import { decodeTextAttachment } from "@/lib/text-attachments"
import { consumeDailyUsage, releaseDailyUsage } from "@/lib/usage"
import {
  ALLOWED_FILE_TYPE_SET,
  EXCEL_FILE_ERROR,
  isExcelFile,
  MAX_FILE_SIZE_BYTES,
  TEXT_ATTACHMENT_FORMATS,
} from "@niro/shared/uploads"
import { fileTypeFromBuffer } from "file-type"
import { NextResponse } from "next/server"

export const runtime = "nodejs"
export const maxDuration = 60

export async function POST(req: Request) {
  const { userId, supabase } = await authenticateRequest()
  if (!userId || !supabase) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const formData = await req.formData().catch(() => undefined)
  const file = formData?.get("file")
  const chatId = formData?.get("chatId")

  if (!(file instanceof File) || typeof chatId !== "string" || !chatId) {
    return NextResponse.json(
      { error: "Missing file or chatId" },
      { status: 400 }
    )
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      {
        error: `File size exceeds ${MAX_FILE_SIZE_BYTES / (1024 * 1024)}MB limit`,
      },
      { status: 400 }
    )
  }

  const bytes = new Uint8Array(await file.arrayBuffer())
  const extension = extname(file.name).toLowerCase()
  const textFormat = TEXT_ATTACHMENT_FORMATS.find(({ extensions }) =>
    extensions.some((candidate) => candidate === extension)
  )
  const format = textFormat
    ? { mime: textFormat.mime, ext: extension.slice(1) }
    : await fileTypeFromBuffer(bytes.slice(0, 4100))
  if (
    !format ||
    !ALLOWED_FILE_TYPE_SET.has(format.mime) ||
    (textFormat && decodeTextAttachment(bytes, textFormat.mime) === undefined)
  ) {
    return NextResponse.json(
      {
        error: isExcelFile(file.name)
          ? EXCEL_FILE_ERROR
          : "File type not supported or doesn't match its extension",
      },
      { status: 400 }
    )
  }

  // The service role records the file, so row level security won't check the chat.
  const { data: chat, error: chatError } = await supabase
    .from("chats")
    .select("id")
    .eq("id", chatId)
    .eq("user_id", userId)
    .maybeSingle()
  if (chatError) {
    console.error("Failed to load the chat for an upload:", chatError)
    return NextResponse.json(
      { error: "Failed to upload file" },
      { status: 500 }
    )
  }
  if (!chat) {
    return NextResponse.json({ error: "Chat not found." }, { status: 404 })
  }

  let claimedAt: string | undefined
  try {
    claimedAt = await consumeDailyUsage(userId, "upload")
    const url = await storeChatFile(supabase, {
      chatId,
      userId,
      directory: UPLOAD_DIRECTORY,
      extension: format.ext,
      name: file.name,
      mediaType: format.mime,
      body: new Blob([bytes], { type: format.mime }),
      sizeBytes: file.size,
    })
    return NextResponse.json({ name: file.name, contentType: format.mime, url })
  } catch (error) {
    if (error instanceof UsageLimitError) {
      return NextResponse.json(
        {
          error: error.message,
          code: DAILY_FILE_LIMIT_REACHED,
          resetAt: error.resetAt,
        },
        { status: 429 }
      )
    }
    console.error("Failed to store attachment:", error)
    if (claimedAt) await releaseDailyUsage(userId, "upload", claimedAt)
    return NextResponse.json(
      { error: "Failed to upload file" },
      { status: 500 }
    )
  }
}
