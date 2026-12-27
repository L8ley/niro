import {
  DAILY_FILE_LIMIT_REACHED,
  dailyLimitNoticeSchema,
  type DailyLimitNotice,
} from "@/lib/daily-usage"
import type { Attachment } from "@/lib/message-utils"
import { z } from "zod"

export type { Attachment } from "@/lib/message-utils"

export class FileUploadLimitError extends Error {
  constructor(readonly notice: DailyLimitNotice) {
    super(notice.error)
  }
}

export const attachmentSchema = z.object({
  name: z.string().min(1),
  contentType: z.string().min(1),
  url: z.url({ protocol: /^https?$/ }),
})

export async function uploadAttachment(
  file: File,
  chatId: string
): Promise<Attachment> {
  const form = new FormData()
  form.append("file", file)
  form.append("chatId", chatId)

  const res = await fetch("/api/attachments", {
    method: "POST",
    body: form,
  })

  if (!res.ok) {
    const body: unknown = await res.json().catch(() => null)
    const notice = dailyLimitNoticeSchema.safeParse(body)
    if (notice.success && notice.data.code === DAILY_FILE_LIMIT_REACHED) {
      throw new FileUploadLimitError(notice.data)
    }
    const message =
      body &&
      typeof body === "object" &&
      "error" in body &&
      typeof body.error === "string"
        ? body.error
        : "Failed to upload file"
    throw new Error(message)
  }

  const parsed = attachmentSchema.safeParse(await res.json())
  if (!parsed.success)
    throw new Error("Couldn't read the uploaded file details.")
  return parsed.data
}
