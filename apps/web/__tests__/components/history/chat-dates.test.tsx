import "@/__tests__/ui-sdk-setup"
import { formatDate, groupChatsByDate } from "@/app/components/history/utils"
import { AppSidebar } from "@/app/components/layout/sidebar/app-sidebar"
import { SidebarProvider } from "@/components/ui/sidebar"
import type { Chat } from "@/lib/chat-store/types"
import { TanstackQueryProvider } from "@/lib/tanstack-query/tanstack-query-provider"
import { render } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const store = vi.hoisted(() => ({ history: new Array<unknown>() }))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/",
  useParams: () => ({}),
}))
vi.mock("@/lib/chat-store/chats/provider", () => ({
  useChats: () => ({ history: store.history, isLoading: false }),
}))
vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ user: { id: "user-1" } }),
}))
vi.mock("@/lib/projects/use-projects", () => ({
  useProjects: () => ({ data: [], isError: false }),
}))

const SECOND_MS = 1000
const MINUTE_MS = 60 * SECOND_MS
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS
const now = new Date(2026, 10, 18, 12)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(now)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

it.each([
  [-MINUTE_MS, "Just now"],
  [59 * SECOND_MS, "Just now"],
  [MINUTE_MS, "1 minute ago"],
  [59 * MINUTE_MS, "59 minutes ago"],
  [HOUR_MS, "1 hour ago"],
  [DAY_MS - MINUTE_MS, "23 hours ago"],
  [DAY_MS, "1 day ago"],
  [7 * DAY_MS - MINUTE_MS, "6 days ago"],
  [7 * DAY_MS, "November 11"],
])("describes a date %i ms in the past as %s", (ageMs, text) => {
  expect(formatDate(new Date(now.getTime() - ageMs).toISOString())).toBe(text)
})

it("adds the year to dates from another year and handles a missing date", () => {
  expect(formatDate(new Date(2026, 0, 2, 12).toISOString())).toBe("January 2")
  expect(formatDate(new Date(2025, 11, 31, 12).toISOString())).toBe(
    "December 31, 2025"
  )
  expect(formatDate(null)).toBe("No date")
  expect(formatDate()).toBe("No date")
})

it("groups sidebar chats by local calendar date, newest group first", () => {
  store.history = [
    ["Midnight", new Date(2026, 10, 18)],
    ["Last night", new Date(2026, 10, 17, 23, 59)],
    ["A week back", new Date(2026, 10, 11, 0, 1)],
    ["Over a week", new Date(2026, 10, 10, 23, 59)],
    ["Last month", new Date(2026, 9, 25)],
    ["Spring", new Date(2026, 2, 5)],
    ["Two years back", new Date(2024, 4, 1)],
    ["Last year", new Date(2025, 11, 20)],
  ].map(
    ([title, updatedAt]): Chat => ({
      id: String(title),
      title: String(title),
      user_id: "user-1",
      created_at: null,
      updated_at: new Date(updatedAt).toISOString(),
      model: null,
      project_id: null,
      composio_session_id: null,
      public: false,
    })
  )
  const { container } = render(
    <SidebarProvider>
      <AppSidebar />
    </SidebarProvider>,
    { wrapper: TanstackQueryProvider }
  )
  const groupsAndChats = Array.from(container.querySelectorAll("*")).filter(
    (element) => element.matches("h3, a[href^='/c/']")
  )
  expect(groupsAndChats.map((element) => element.textContent)).toEqual([
    "Today",
    "Midnight",
    "Last 7 days",
    "Last night",
    "A week back",
    "Last 30 days",
    "Over a week",
    "Last month",
    "This year",
    "Spring",
    "2025",
    "Last year",
    "2024",
    "Two years back",
  ])
})

function chatUpdatedAt(updatedAt: Date): Chat {
  return {
    id: updatedAt.toISOString(),
    title: null,
    user_id: "user-1",
    created_at: null,
    updated_at: updatedAt.toISOString(),
    model: null,
    project_id: null,
    composio_session_id: null,
    public: false,
  }
}

it("counts calendar days when the clocks changed in between", () => {
  vi.stubEnv("TZ", "America/Chicago")
  vi.setSystemTime(new Date(2026, 10, 5, 12))
  const weekAgo = new Date(2026, 9, 29, 0, 30)
  const monthAgo = new Date(2026, 9, 6, 0, 30)
  expect(weekAgo.getTimezoneOffset()).not.toBe(new Date().getTimezoneOffset())

  const groups = groupChatsByDate([weekAgo, monthAgo].map(chatUpdatedAt))
  expect(groups).toEqual([
    { name: "Last 7 days", chats: [chatUpdatedAt(weekAgo)] },
    { name: "Last 30 days", chats: [chatUpdatedAt(monthAgo)] },
  ])
})

it("keeps recent chats out of last year's group in early January", () => {
  vi.setSystemTime(new Date(2027, 0, 3, 12))
  const groups = groupChatsByDate(
    [new Date(2026, 11, 20), new Date(2026, 10, 1)].map(chatUpdatedAt)
  )
  expect(groups.map((group) => group.name)).toEqual(["Last 30 days", "2026"])
})
