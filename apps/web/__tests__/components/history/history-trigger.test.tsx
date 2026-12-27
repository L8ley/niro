import "@/__tests__/ui-sdk-setup"
import { HistoryTrigger } from "@/app/components/history/history-trigger"
import { ActiveChatProvider } from "@/lib/chat-store/active-chat/provider"
import * as db from "@/lib/chat-store/chats/api"
import { ChatsProvider } from "@/lib/chat-store/chats/provider"
import type { Chat } from "@/lib/chat-store/types"
import { TanstackQueryProvider } from "@/lib/tanstack-query/tanstack-query-provider"
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { beforeEach, expect, it, vi } from "vitest"

const navigation = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock("next/navigation", () => ({
  useRouter: () => navigation,
  usePathname: () => "/c/open",
}))
vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ user: { id: "user-1" } }),
}))
vi.mock("@/lib/projects/use-projects", () => ({
  useProjects: () => ({ data: [], isError: false }),
}))
vi.mock("@/lib/chat-store/chats/api", () => ({
  fetchChats: vi.fn(),
  subscribeToChatUpdates: vi.fn(),
  updateChatModel: vi.fn(),
  deleteChat: vi.fn(),
  createNewChat: vi.fn(),
  updateChatTitleInDb: vi.fn(),
}))

const openChat: Chat = {
  id: "open",
  title: "Trip ideas",
  user_id: "user-1",
  model: null,
  created_at: "2026-11-18T12:00:00Z",
  updated_at: "2026-11-18T12:00:00Z",
  composio_session_id: null,
  project_id: null,
  public: false,
  hasMessages: true,
}
const otherChat: Chat = { ...openChat, id: "other", title: "Dinner plan" }
const unusedChat: Chat = {
  ...openChat,
  id: "unused",
  title: "Never started",
  hasMessages: false,
}

beforeEach(() => {
  vi.resetAllMocks()
  let savedChats = [openChat, otherChat, unusedChat]
  vi.mocked(db.fetchChats).mockImplementation(async () => savedChats)
  vi.mocked(db.deleteChat).mockImplementation(async (id) => {
    savedChats = savedChats.filter((chat) => chat.id !== id)
  })
})

async function openHistory() {
  render(
    <TanstackQueryProvider>
      <ChatsProvider userId="user-1">
        <ActiveChatProvider>
          <HistoryTrigger />
        </ActiveChatProvider>
      </ChatsProvider>
    </TanstackQueryProvider>
  )
  fireEvent.click(screen.getByRole("button", { name: "Search history" }))
  await screen.findByRole("link", { name: "Trip ideas" })
}

async function confirmDelete(title: string) {
  fireEvent.click(screen.getByRole("button", { name: `Actions for ${title}` }))
  fireEvent.click(await screen.findByRole("menuitem", { name: "Delete chat" }))
  const confirmation = await screen.findByRole("alertdialog")
  fireEvent.click(
    within(confirmation).getByRole("button", { name: "Delete forever" })
  )
}

it("lists started chats and marks the open one", async () => {
  await openHistory()
  expect(screen.getByRole("link", { name: "Dinner plan" })).toBeTruthy()
  expect(screen.queryByRole("link", { name: "Never started" })).toBeNull()
  expect(
    screen
      .getByRole("link", { name: "Trip ideas" })
      .getAttribute("aria-current")
  ).toBe("page")
})

it("closes and goes home after the open chat is deleted", async () => {
  await openHistory()
  await confirmDelete("Trip ideas")
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "History" })).toBeNull()
  )
  expect(db.deleteChat).toHaveBeenCalledOnce()
  expect(navigation.push).toHaveBeenCalledExactlyOnceWith("/")
})

it("stays open on the same page after another chat is deleted", async () => {
  await openHistory()
  await confirmDelete("Dinner plan")
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
  expect(screen.getByRole("dialog", { name: "History" })).toBeTruthy()
  expect(screen.queryByRole("link", { name: "Dinner plan" })).toBeNull()
  expect(navigation.push).not.toHaveBeenCalled()
})

it("keeps the open chat and its page when deleting it fails", async () => {
  vi.mocked(db.deleteChat).mockRejectedValue(new Error("Offline"))
  await openHistory()
  await confirmDelete("Trip ideas")
  expect(
    await within(screen.getByRole("alertdialog")).findByRole("alert")
  ).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
  expect(await screen.findByRole("link", { name: "Trip ideas" })).toBeTruthy()
  expect(navigation.push).not.toHaveBeenCalled()
})
