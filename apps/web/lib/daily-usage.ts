import { z } from "zod"

export const DAILY_LIMIT_REACHED = "DAILY_LIMIT_REACHED"
export const DAILY_FILE_LIMIT_REACHED = "DAILY_FILE_LIMIT_REACHED"

export const dailyLimitNoticeSchema = z.object({
  error: z.string(),
  code: z.enum([DAILY_LIMIT_REACHED, DAILY_FILE_LIMIT_REACHED]),
  resetAt: z.iso.datetime(),
})

export type DailyLimitNotice = z.infer<typeof dailyLimitNoticeSchema>

export function getNextDailyResetAt(now: Date): string {
  const reset = new Date(now)
  reset.setUTCHours(24, 0, 0, 0)
  return reset.toISOString()
}

export function formatDailyResetTime(resetAt: string): string {
  return new Date(resetAt).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
}
