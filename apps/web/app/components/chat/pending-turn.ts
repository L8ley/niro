import { dailyLimitNoticeSchema } from "@/lib/daily-usage"
import { attachmentSchema } from "@/lib/file-handling"
import { z } from "zod"

const failureSchema = z.object({
  message: z.string(),
  limit: dailyLimitNoticeSchema.optional(),
  turn: z.object({
    id: z.string().min(1),
    text: z.string(),
    attachments: z.array(attachmentSchema),
  }),
})

export type SendFailure = z.infer<typeof failureSchema>
export type PendingTurn = SendFailure["turn"]

export function readPendingTurn(key: string): SendFailure | null {
  const saved = localStorage.getItem(key)
  if (!saved) return null
  try {
    return failureSchema.parse(JSON.parse(saved))
  } catch {
    localStorage.removeItem(key)
    return null
  }
}

export function describeFailure(error: Error) {
  const fallback = "Couldn't send your message."
  if (!error.message.startsWith("{")) {
    const isGeneric = [
      "fetch failed",
      "Failed to fetch",
      "An error occurred",
      "",
    ].includes(error.message)
    return {
      message:
        isGeneric || error.message.startsWith("<") ? fallback : error.message,
    }
  }
  try {
    const body: unknown = JSON.parse(error.message)
    const limit = dailyLimitNoticeSchema.safeParse(body)
    if (limit.success) return { message: limit.data.error, limit: limit.data }
    const parsed = z.object({ error: z.string().min(1) }).safeParse(body)
    return { message: parsed.success ? parsed.data.error : fallback }
  } catch {
    return { message: fallback }
  }
}
