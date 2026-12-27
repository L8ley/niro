import "@/__tests__/ui-sdk-setup"
import { ProjectChatItem } from "@/app/components/layout/sidebar/project-chat-item"
import { SidebarItem } from "@/app/components/layout/sidebar/sidebar-item"
import type { Chat } from "@/lib/chat-store/types"
import { NEW_CHAT_TITLE } from "@/lib/config"
import { toast } from "@/lib/toast"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/toast", () => ({ toast: vi.fn() }))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock("@/lib/chat-store/active-chat/provider", () => ({
  useActiveChat: () => ({ chatId: "chat-1" }),
}))
vi.mock("@/lib/chat-store/chats/provider", () => ({
  useChats: () => ({ updateTitle, deleteChat }),
}))

const updateTitle = vi
  .fn<(id: string, title: string) => Promise<void>>()
  .mockResolvedValue(undefined)
const deleteChat = vi.fn().mockResolvedValue(undefined)

const chat = {
  id: "chat-1",
  title: "Original title",
  project_id: null,
  public: false,
  user_id: "user-1",
  created_at: "2026-11-18T12:00:00Z",
  updated_at: null,
  model: null,
  composio_session_id: null,
} satisfies Chat

async function startRename(title = chat.title) {
  fireEvent.click(screen.getByRole("button", { name: `Actions for ${title}` }))
  fireEvent.click(await screen.findByRole("menuitem", { name: "Rename" }))
  const input = screen.getByRole<HTMLInputElement>("textbox", {
    name: "Chat title",
  })
  await waitFor(() => {
    expect(document.activeElement).toBe(input)
    expect(input.selectionStart).toBe(0)
    expect(input.selectionEnd).toBe(input.value.length)
  })
  expect(input.value).toBe(title)
  expect(screen.queryByRole("menu")).toBeNull()
  return input
}

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.unstubAllGlobals())

describe.each([
  { name: "sidebar row", View: SidebarItem },
  { name: "project card", View: ProjectChatItem },
])("chat rename in the $name", ({ View }) => {
  it("keeps the link focused and exposes only its generated title", () => {
    const { rerender } = render(
      <View chat={{ ...chat, title: NEW_CHAT_TITLE }} currentChatId={chat.id} />
    )
    const link = screen.getByRole("link", { name: /^New Chat/ })
    link.focus()
    rerender(<View chat={chat} currentChatId={chat.id} />)
    expect(screen.getByRole("link", { name: /^Original title/ })).toBe(link)
    expect(document.activeElement).toBe(link)
    expect(screen.queryByRole("link", { name: /New Chat/ })).toBeNull()
  })

  it("selects the current title, saves on Enter, and contains editing events", async () => {
    const onClick = vi.fn()
    const onKeyDown = vi.fn()
    render(
      <div onClick={onClick} onKeyDown={onKeyDown}>
        <View chat={chat} currentChatId={chat.id} />
      </div>
    )
    const input = await startRename()
    onClick.mockClear()

    fireEvent.mouseDown(input)
    fireEvent.click(input)
    expect(updateTitle).not.toHaveBeenCalled()
    expect(onClick).not.toHaveBeenCalled()

    fireEvent.input(input, { target: { value: "Revised title" } })
    expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(false)
    expect(onKeyDown).not.toHaveBeenCalled()
    expect(updateTitle).toHaveBeenCalledExactlyOnceWith(
      chat.id,
      "Revised title"
    )
    expect(screen.queryByRole("textbox")).toBeNull()
    expect(screen.getByRole("link").getAttribute("href")).toBe(`/c/${chat.id}`)
    expect(
      screen.getByRole("button", { name: `Actions for ${chat.title}` })
    ).toBeTruthy()
  })

  it("reports a rejected rename once", async () => {
    updateTitle.mockRejectedValueOnce(new Error("Rename failed"))
    render(<View chat={chat} currentChatId={chat.id} />)
    const input = await startRename()
    fireEvent.input(input, { target: { value: "Revised title" } })
    fireEvent.keyDown(input, { key: "Enter" })
    await waitFor(() =>
      expect(toast).toHaveBeenCalledExactlyOnceWith({
        status: "error",
        title: "Failed to update title",
      })
    )
    expect(screen.getByRole("link").textContent).toContain(chat.title)
  })

  it.each([
    { change: "nothing", value: chat.title },
    { change: "only spaces around it", value: `  ${chat.title} ` },
    { change: "the title to spaces", value: "   " },
  ])("saves nothing after changing $change", async ({ value }) => {
    render(<View chat={chat} currentChatId={chat.id} />)
    const input = await startRename()
    fireEvent.input(input, { target: { value } })
    fireEvent.keyDown(input, { key: "Enter" })
    expect(screen.queryByRole("textbox")).toBeNull()
    expect(updateTitle).not.toHaveBeenCalled()
  })

  it("leaves Enter and Escape to an input method that is composing", async () => {
    render(<View chat={chat} currentChatId={chat.id} />)
    const input = await startRename()
    fireEvent.input(input, { target: { value: "日本" } })
    fireEvent.keyDown(input, { key: "Enter", isComposing: true })
    fireEvent.keyDown(input, { key: "Escape", isComposing: true })
    expect(screen.getByRole("textbox")).toBe(input)
    expect(updateTitle).not.toHaveBeenCalled()
  })

  it.each(["Enter", "Escape"])(
    "returns focus to the chat's actions after %s",
    async (key) => {
      render(<View chat={chat} currentChatId={chat.id} />)
      fireEvent.keyDown(await startRename(), { key })
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: `Actions for ${chat.title}` })
      )
    }
  )

  it("discards the draft on Escape and uses the latest title when reopened", async () => {
    const { rerender } = render(<View chat={chat} currentChatId={chat.id} />)
    const input = await startRename()
    fireEvent.input(input, { target: { value: "Discard this" } })
    expect(fireEvent.keyDown(input, { key: "Escape" })).toBe(false)
    expect(screen.queryByRole("textbox")).toBeNull()
    expect(updateTitle).not.toHaveBeenCalled()

    const title = "Title from another session"
    rerender(<View chat={{ ...chat, title }} currentChatId={chat.id} />)
    await startRename(title)
    expect(updateTitle).not.toHaveBeenCalled()
  })

  it.each([
    { device: "desktop", width: 1024, pressOutside: fireEvent.mouseDown },
    { device: "mobile", width: 390, pressOutside: fireEvent.touchStart },
  ])(
    "saves once on $device when pressing outside",
    async ({ width, pressOutside }) => {
      vi.stubGlobal("innerWidth", width)
      render(
        <>
          <View chat={chat} currentChatId={chat.id} />
          <button type="button">Outside</button>
        </>
      )
      const outside = screen.getByRole("button", { name: "Outside" })
      pressOutside(outside)
      expect(updateTitle).not.toHaveBeenCalled()

      const input = await startRename()
      fireEvent.input(input, { target: { value: "Outside save" } })
      pressOutside(outside)
      pressOutside(outside)
      expect(screen.queryByRole("textbox")).toBeNull()
      expect(updateTitle).toHaveBeenCalledExactlyOnceWith(
        chat.id,
        "Outside save"
      )
    }
  )

  it("saves and cancels with the editor buttons", async () => {
    render(<View chat={chat} currentChatId={chat.id} />)
    const input = await startRename()
    fireEvent.input(input, { target: { value: "Discard this" } })
    fireEvent.click(screen.getByRole("button", { name: "Cancel rename" }))
    expect(screen.queryByRole("textbox")).toBeNull()
    expect(updateTitle).not.toHaveBeenCalled()

    const reopenedInput = await startRename()
    fireEvent.input(reopenedInput, { target: { value: "Button save" } })
    fireEvent.click(screen.getByRole("button", { name: "Save title" }))
    expect(screen.queryByRole("textbox")).toBeNull()
    expect(updateTitle).toHaveBeenCalledExactlyOnceWith(chat.id, "Button save")
  })
})
