import type { Chat } from "@/lib/chat-store/types"

const MINUTE_MS = 60 * 1000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS
const RELATIVE_DATE_LIMIT_MS = 7 * DAY_MS

const relativeTime = new Intl.RelativeTimeFormat("en-US")

export function formatDate(date?: string | null): string {
  if (!date) return "No date"

  const then = new Date(date)
  const now = new Date()
  const ageMs = now.getTime() - then.getTime()

  if (ageMs < MINUTE_MS) return "Just now"
  if (ageMs < HOUR_MS)
    return relativeTime.format(-Math.floor(ageMs / MINUTE_MS), "minute")
  if (ageMs < DAY_MS)
    return relativeTime.format(-Math.floor(ageMs / HOUR_MS), "hour")
  if (ageMs < RELATIVE_DATE_LIMIT_MS)
    return relativeTime.format(-Math.floor(ageMs / DAY_MS), "day")

  const isThisYear = then.getFullYear() === now.getFullYear()
  return then.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: isThisYear ? undefined : "numeric",
  })
}

type ChatGroup = { name: string; chats: Chat[] }

export function groupChatsByDate(chats: Chat[]): ChatGroup[] {
  const now = new Date()
  const thisYear = now.getFullYear()
  const midnightDaysAgo = (days: number) =>
    new Date(thisYear, now.getMonth(), now.getDate() - days)

  const datedChats = chats
    .filter((chat) => !chat.project_id)
    .map((chat) => ({
      chat,
      updatedAt: chat.updated_at ? new Date(chat.updated_at) : now,
    }))
  const years = new Set(
    datedChats.map(({ updatedAt }) => updatedAt.getFullYear())
  )

  const periods = [
    { name: "Today", start: midnightDaysAgo(0) },
    { name: "Last 7 days", start: midnightDaysAgo(7) },
    { name: "Last 30 days", start: midnightDaysAgo(30) },
    ...[...years]
      .sort((a, b) => b - a)
      .map((year) => ({
        name: year === thisYear ? "This year" : String(year),
        start: new Date(year, 0),
      })),
  ]
  const periodOf = (date: Date) => periods.find(({ start }) => date >= start)

  return periods
    .map((period) => ({
      name: period.name,
      chats: datedChats
        .filter(({ updatedAt }) => periodOf(updatedAt) === period)
        .map(({ chat }) => chat),
    }))
    .filter((group) => group.chats.length > 0)
}
