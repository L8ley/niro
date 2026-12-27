import "@/__tests__/ui-sdk-setup"
import { ProjectChatItem } from "@/app/components/layout/sidebar/project-chat-item"
import { SidebarItem } from "@/app/components/layout/sidebar/sidebar-item"
import type { Chat } from "@/lib/chat-store/types"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const app = vi.hoisted(() => ({
  activeChatId: null as string | null,
  push: vi.fn(),
  removeChat: vi.fn<(id: string) => Promise<void>>(),
}))

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: app.push }) }))
vi.mock("@/lib/chat-store/active-chat/provider", () => ({
  useActiveChat: () => ({ chatId: app.activeChatId }),
}))
vi.mock("@/lib/chat-store/chats/provider", () => ({
  useChats: () => ({
    updateTitle: vi.fn(),
    deleteChat: async (
      id: string,
      currentChatId?: string,
      redirect?: () => void
    ) => {
      await app.removeChat(id)
      if (id === currentChatId) redirect?.()
    },
  }),
}))

const chat: Chat = {
  id: "chat-1",
  title: "Trip ideas",
  project_id: null,
  public: false,
  user_id: "user-1",
  created_at: "2026-11-18T12:00:00Z",
  updated_at: null,
  model: null,
  composio_session_id: null,
}

async function askToDelete() {
  fireEvent.click(
    screen.getByRole("button", { name: "Actions for Trip ideas" })
  )
  fireEvent.click(await screen.findByRole("menuitem", { name: "Delete" }))
  return screen.findByRole("alertdialog", { name: "Delete chat?" })
}

beforeEach(() => {
  vi.clearAllMocks()
  app.removeChat.mockResolvedValue(undefined)
})

describe.each([
  { name: "sidebar row", View: SidebarItem },
  { name: "project card", View: ProjectChatItem },
])("chat deletion from the $name", ({ View }) => {
  it.each([
    { place: "the deleted chat", activeChatId: "chat-1", home: true },
    { place: "another chat", activeChatId: "chat-2", home: false },
    { place: "no chat", activeChatId: null, home: false },
  ])(
    "waits for confirmation while viewing $place",
    async ({ activeChatId, home }) => {
      app.activeChatId = activeChatId
      const deletion = Promise.withResolvers<void>()
      app.removeChat.mockReturnValue(deletion.promise)
      render(<View chat={chat} currentChatId={activeChatId ?? ""} />)

      const confirmation = await askToDelete()
      expect(confirmation.textContent).toContain("Trip ideas")
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
      expect(app.removeChat).not.toHaveBeenCalled()

      await askToDelete()
      fireEvent.click(screen.getByRole("button", { name: "Delete" }))
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
      expect(app.removeChat).toHaveBeenCalledExactlyOnceWith("chat-1")
      expect(app.push).not.toHaveBeenCalled()

      await act(async () => deletion.resolve())
      expect(app.push.mock.calls).toEqual(home ? [["/"]] : [])
    }
  )

  it("stays on the chat and handles the rejection when deleting fails", async () => {
    app.activeChatId = "chat-1"
    app.removeChat.mockRejectedValue(new Error("Delete failed"))
    render(<View chat={chat} currentChatId="chat-1" />)
    await askToDelete()
    fireEvent.click(screen.getByRole("button", { name: "Delete" }))
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    expect(app.push).not.toHaveBeenCalled()
  })
})

it("names an untitled chat", () => {
  render(<SidebarItem chat={{ ...chat, title: null }} currentChatId="" />)
  expect(screen.getByRole("link", { name: "Untitled chat" })).toBeTruthy()
  expect(
    screen.getByRole("button", { name: "Actions for Untitled chat" })
  ).toBeTruthy()
})

it("dates a project card by its last activity", () => {
  vi.useFakeTimers({ now: new Date("2026-11-20T12:00:00Z") })
  try {
    const { rerender } = render(<ProjectChatItem chat={chat} />)
    expect(screen.getByRole("link").textContent).toContain("2 days ago")
    rerender(
      <ProjectChatItem chat={{ ...chat, updated_at: "2026-11-20T09:00:00Z" }} />
    )
    expect(screen.getByRole("link").textContent).toContain("3 hours ago")
  } finally {
    vi.useRealTimers()
  }
})
