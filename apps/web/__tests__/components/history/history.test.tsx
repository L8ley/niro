import "@/__tests__/ui-sdk-setup"
import { HistoryDialog } from "@/app/components/history/history-dialog"
import type { Chat } from "@/lib/chat-store/types"
import { TanstackQueryProvider } from "@/lib/tanstack-query/tanstack-query-provider"
import type { Tables } from "@niro/shared/database.types"
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { useState } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const activeChat = vi.hoisted(() => ({ chatId: null as string | null }))
const navigation = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock("next/navigation", () => ({
  useRouter: () => navigation,
  usePathname: () => "/",
}))
vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ user: { id: "user" } }),
}))
vi.mock("@/lib/chat-store/active-chat/provider", () => ({
  useActiveChat: () => ({ chatId: activeChat.chatId }),
}))

const agent = createAgent()
const history: Chat[] = [
  {
    id: "design",
    title: "Design notes",
    user_id: "user",
    created_at: "2026-11-14T12:00:00Z",
    updated_at: null,
    model: null,
    project_id: null,
    composio_session_id: null,
    public: false,
  },
  {
    id: "release",
    title: "Release plan",
    user_id: "user",
    created_at: "2026-10-01T12:00:00Z",
    updated_at: "2026-11-16T12:00:00Z",
    model: null,
    project_id: null,
    composio_session_id: null,
    public: false,
  },
  {
    id: "project",
    title: "Project research",
    user_id: "user",
    created_at: "2026-11-15T12:00:00Z",
    updated_at: null,
    model: null,
    project_id: "project-one",
    composio_session_id: null,
    public: false,
  },
]

function History({
  chats = history,
  projects,
  isLoading = false,
  save = async () => {},
  remove = async () => {},
}: {
  chats?: Chat[]
  projects?: Tables<"projects">[]
  isLoading?: boolean
  save?: (id: string, title: string) => Promise<void>
  remove?: (id: string) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  return (
    <HistoryDialog
      chatHistory={chats}
      projects={projects && { data: projects, isError: false }}
      isLoading={isLoading}
      onSaveEdit={save}
      onConfirmDelete={remove}
      trigger={<button>Search conversations</button>}
      isOpen={open}
      setIsOpen={setOpen}
      hasPopover={false}
    />
  )
}

async function openHistory() {
  fireEvent.click(screen.getByRole("button", { name: "Search conversations" }))
  return screen.findByRole<HTMLInputElement>("textbox", {
    name: "Search history",
  })
}

async function chooseChatAction(
  title: string,
  action: "Rename chat" | "Delete chat"
) {
  fireEvent.click(screen.getByRole("button", { name: `Actions for ${title}` }))
  fireEvent.click(await screen.findByRole("menuitem", { name: action }))
}

beforeEach(() => {
  activeChat.chatId = null
  navigation.push.mockClear()
})

describe("history", () => {
  it("opens projects and finds their chats by project name in fullscreen", async () => {
    const project = {
      id: "project-one",
      instructions: "",
      name: "Community garden",
      user_id: "user",
      created_at: null,
    }
    render(<History projects={[project]} />, { wrapper: TanstackQueryProvider })
    const search = await openHistory()
    expect(screen.getByRole("button", { name: "New project" })).toBeTruthy()
    expect(
      screen.getByRole("link", { name: project.name }).getAttribute("href")
    ).toBe("/p/project-one")
    fireEvent.input(search, { target: { value: "GARDEN" } })
    const result = screen.getByRole("link", { name: "Project research" })
    expect(result.getAttribute("href")).toBe("/c/project")
    expect(result.getAttribute("aria-description")).toBe(project.name)
    expect(screen.queryByRole("link", { name: "Design notes" })).toBeNull()
  })

  it("orders all chats by recent activity with creation time as a fallback", async () => {
    render(<History />)
    await openHistory()
    const links = screen.getAllByRole("link")
    expect(links.map((link) => link.textContent)).toEqual([
      expect.stringContaining("Release plan"),
      expect.stringContaining("Project research"),
      expect.stringContaining("Design notes"),
    ])
    for (const link of links) {
      expect(within(link).queryByRole("button")).toBeNull()
      expect(within(link).queryByRole("textbox")).toBeNull()
    }
  })

  it("moves native link focus through results with Down and Up", async () => {
    render(<History />)
    const input = await openHistory()
    const links = within(
      screen.getByRole("list", { name: "Conversations" })
    ).getAllByRole("link")
    input.focus()
    fireEvent.keyDown(input, { key: "ArrowDown" })
    await waitFor(() => expect(document.activeElement).toBe(links[0]))
    fireEvent.keyDown(links[0], { key: "ArrowDown" })
    await waitFor(() => expect(document.activeElement).toBe(links[1]))
    fireEvent.keyDown(links[1], { key: "ArrowUp" })
    await waitFor(() => expect(document.activeElement).toBe(links[0]))
    fireEvent.keyDown(links[0], { key: "ArrowUp" })
    await waitFor(() => expect(document.activeElement).toBe(input))
    expect(screen.queryByRole("combobox")).toBeNull()
    expect(input.getAttribute("aria-activedescendant")).toBeNull()
    for (const link of links)
      expect(link.getAttribute("aria-selected")).toBeNull()
  })

  it("focuses the last matching result with Up from search", async () => {
    render(<History />)
    const input = await openHistory()
    fireEvent.input(input, { target: { value: "p" } })
    const links = screen.getAllByRole("link")
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/c/release",
      "/c/project",
    ])
    input.focus()
    fireEvent.keyDown(input, { key: "ArrowUp" })
    await waitFor(() => expect(document.activeElement).toBe(links[1]))
    fireEvent.keyDown(links[1], { key: "ArrowUp" })
    await waitFor(() => expect(document.activeElement).toBe(links[0]))
  })

  it("leaves Enter activation on a focused result to the native link", async () => {
    render(<History />)
    await openHistory()
    const link = screen.getByRole("link", { name: "Project research" })
    link.focus()
    expect(fireEvent.keyDown(link, { key: "Enter" })).toBe(true)
    expect(link.getAttribute("href")).toBe("/c/project")
    expect(navigation.push).not.toHaveBeenCalled()
  })

  it("keeps focus in search when arrows have no available results", async () => {
    const view = render(<History />)
    const input = await openHistory()
    fireEvent.input(input, { target: { value: "unmatched title" } })
    input.focus()
    expect(fireEvent.keyDown(input, { key: "ArrowDown" })).toBe(true)
    expect(document.activeElement).toBe(input)
    expect(fireEvent.keyDown(input, { key: "ArrowUp" })).toBe(true)
    expect(document.activeElement).toBe(input)
    fireEvent.input(input, { target: { value: "" } })
    view.rerender(<History isLoading />)
    expect(fireEvent.keyDown(input, { key: "ArrowDown" })).toBe(true)
    expect(document.activeElement).toBe(input)
    expect(fireEvent.keyDown(input, { key: "ArrowUp" })).toBe(true)
    expect(document.activeElement).toBe(input)
  })

  it("leaves arrow keys inside a chat menu to that menu", async () => {
    render(<History />)
    await openHistory()
    fireEvent.click(
      screen.getByRole("button", { name: "Actions for Project research" })
    )
    const rename = await screen.findByRole("menuitem", { name: "Rename chat" })
    const remove = screen.getByRole("menuitem", { name: "Delete chat" })
    rename.focus()
    fireEvent.keyDown(rename, { key: "ArrowDown" })
    await waitFor(() => expect(document.activeElement).toBe(remove))
    fireEvent.keyDown(remove, { key: "Enter" })
    expect(
      await screen.findByRole("alertdialog", { name: "Delete chat?" })
    ).toBeTruthy()
  })

  it("recovers focus when a focused chat is removed", async () => {
    const view = render(<History />)
    const input = await openHistory()
    screen.getByRole("link", { name: "Release plan" }).focus()
    view.rerender(
      <History chats={history.filter((chat) => chat.id !== "release")} />
    )
    await waitFor(() =>
      expect(screen.getAllByRole("link")).toContain(document.activeElement)
    )
    view.rerender(<History chats={[]} />)
    await waitFor(() => expect(document.activeElement).toBe(input))
  })

  it("searches chat links, closes on opening one, and resets on reopening", async () => {
    render(<History />)
    const input = await openHistory()
    fireEvent.input(input, { target: { value: "Design" } })
    await waitFor(() => expect(screen.getAllByRole("link")).toHaveLength(1))
    const link = screen.getByRole("link", { name: "Design notes" })
    expect(link.getAttribute("href")).toBe("/c/design")
    // jsdom cannot follow links; the browser check covers navigation.
    window.addEventListener("click", (event) => event.preventDefault(), {
      once: true,
    })
    fireEvent.click(link)
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "History" })).toBeNull()
    )
    const reopenedInput = await openHistory()
    expect(reopenedInput.value).toBe("")
    expect(screen.getAllByRole("link")).toHaveLength(history.length)
  })

  it("keeps history open when a chat is opened with a modifier key", async () => {
    render(<History />)
    const input = await openHistory()
    fireEvent.input(input, { target: { value: "Design" } })
    const link = screen.getByRole("link", { name: "Design notes" })
    window.addEventListener("click", (event) => event.preventDefault(), {
      once: true,
    })
    fireEvent.click(link, { ctrlKey: true })
    expect(screen.getByRole("dialog", { name: "History" })).toBeTruthy()
    expect(input.value).toBe("Design")
    expect(screen.getAllByRole("link")).toHaveLength(1)
  })

  it("opens the most recent matching chat when search is submitted", async () => {
    render(<History />)
    const input = await openHistory()
    fireEvent.input(input, { target: { value: "p" } })
    expect(screen.getAllByRole("link")).toHaveLength(2)
    fireEvent.submit(screen.getByRole("search", { name: "History" }))
    expect(navigation.push).toHaveBeenCalledWith("/c/release")
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "History" })).toBeNull()
    )
  })

  it("keeps search open on submission without results or while loading", async () => {
    const view = render(<History />)
    const input = await openHistory()
    fireEvent.input(input, { target: { value: "unmatched title" } })
    fireEvent.submit(screen.getByRole("search", { name: "History" }))
    expect(screen.getByRole("dialog", { name: "History" })).toBeTruthy()
    expect(navigation.push).not.toHaveBeenCalled()
    fireEvent.input(input, { target: { value: "" } })
    view.rerender(<History isLoading />)
    expect(screen.getByText("Loading conversations")).toBeTruthy()
    fireEvent.submit(screen.getByRole("search", { name: "History" }))
    expect(screen.getByRole("dialog", { name: "History" })).toBeTruthy()
    expect(navigation.push).not.toHaveBeenCalled()
  })

  it("closes without navigating when search submits the current chat", async () => {
    activeChat.chatId = "release"
    render(<History />)
    await openHistory()
    fireEvent.submit(screen.getByRole("search", { name: "History" }))
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "History" })).toBeNull()
    )
    expect(navigation.push).not.toHaveBeenCalled()
  })

  it("opens with the platform shortcut and returns focus after Escape", async () => {
    render(<History />)
    const trigger = screen.getByRole("button", { name: "Search conversations" })
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true })
    const input = await screen.findByRole("textbox", { name: "Search history" })
    fireEvent.keyDown(input, { key: "Escape" })
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "History" })).toBeNull()
    )
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it("identifies the current chat and closes without navigating when it is opened", async () => {
    activeChat.chatId = "release"
    render(<History />)
    await openHistory()
    const link = screen.getByRole("link", { name: "Release plan" })
    expect(link.getAttribute("aria-current")).toBe("page")
    expect(fireEvent.click(link)).toBe(false)
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "History" })).toBeNull()
    )
  })

  it("opens actions for a specific chat without searching or opening its link", async () => {
    render(<History />)
    const search = await openHistory()
    await chooseChatAction("Project research", "Rename chat")
    const dialog = await screen.findByRole("dialog", { name: "Rename chat" })
    expect(
      within(dialog).getByRole<HTMLInputElement>("textbox", {
        name: "Chat title",
      }).value
    ).toBe("Project research")
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))
    expect(await screen.findByRole("dialog", { name: "History" })).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(search))
  })

  it("distinguishes loading, empty history, and an unmatched search", async () => {
    const view = render(<History chats={[]} isLoading />)
    await openHistory()
    expect(screen.getByText("Loading conversations")).toBeTruthy()
    expect(screen.queryByText("No conversations yet")).toBeNull()
    view.rerender(<History chats={[]} />)
    expect(await screen.findByText("No conversations yet")).toBeTruthy()
    view.rerender(<History />)
    fireEvent.input(screen.getByRole("textbox", { name: "Search history" }), {
      target: { value: "unmatched title" },
    })
    expect(await screen.findByText("No chats found")).toBeTruthy()
    expect(screen.queryByRole("link")).toBeNull()
  })

  it("clears search results and returns focus to the search field", async () => {
    render(<History />)
    const input = await openHistory()
    fireEvent.input(input, { target: { value: " dEsIgN " } })
    expect(screen.getAllByRole("link")).toHaveLength(1)
    expect(screen.getByRole("link", { name: "Design notes" })).toBeTruthy()
    fireEvent.click(
      screen.getByRole("button", { name: "Clear history search" })
    )
    expect(input.value).toBe("")
    expect(screen.getAllByRole("link")).toHaveLength(history.length)
    expect(document.activeElement).toBe(input)
  })

  it("validates a rename and retains the dialog until saving finishes", async () => {
    const pendingSave = Promise.withResolvers<void>()
    const save = vi.fn(() => pendingSave.promise)
    render(<History save={save} />)
    const search = await openHistory()
    await chooseChatAction("Release plan", "Rename chat")
    const dialog = await screen.findByRole("dialog", { name: "Rename chat" })
    const title = within(dialog).getByRole("textbox", { name: "Chat title" })
    fireEvent.input(title, { target: { value: "   " } })
    expect(
      within(dialog)
        .getByRole("button", { name: "Save changes" })
        .hasAttribute("disabled")
    ).toBe(true)
    fireEvent.input(title, { target: { value: "  Updated release  " } })
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Save changes" })
    )
    expect(save).toHaveBeenCalledWith("release", "Updated release")
    expect(
      within(dialog)
        .getByRole("button", { name: "Saving…" })
        .hasAttribute("disabled")
    ).toBe(true)
    await act(async () => pendingSave.resolve())
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Rename chat" })).toBeNull()
    )
    expect(screen.getByRole("dialog", { name: "History" })).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(search))
  })

  it("retains a rename when an optimistic title no longer matches the search", async () => {
    const pendingSave = Promise.withResolvers<void>()
    const save = vi
      .fn()
      .mockImplementationOnce(() => pendingSave.promise)
      .mockResolvedValueOnce(undefined)
    const view = render(<History save={save} />)
    const search = await openHistory()
    fireEvent.input(search, { target: { value: "Release plan" } })
    await chooseChatAction("Release plan", "Rename chat")
    const dialog = await screen.findByRole("dialog", { name: "Rename chat" })
    fireEvent.input(
      within(dialog).getByRole("textbox", { name: "Chat title" }),
      {
        target: { value: "Roadmap" },
      }
    )
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Save changes" })
    )
    view.rerender(
      <History
        save={save}
        chats={history.map((chat) =>
          chat.id === "release" ? { ...chat, title: "Roadmap" } : chat
        )}
      />
    )
    expect(screen.getByRole("dialog", { name: "Rename chat" })).toBe(dialog)
    await act(async () => pendingSave.reject(new Error("Connection lost")))
    expect(await within(dialog).findByRole("alert")).toBeTruthy()
    expect(
      within(dialog).getByRole<HTMLInputElement>("textbox", {
        name: "Chat title",
      }).value
    ).toBe("Roadmap")
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Save changes" })
    )
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Rename chat" })).toBeNull()
    )
    expect(save).toHaveBeenNthCalledWith(2, "release", "Roadmap")
    await waitFor(() => expect(document.activeElement).toBe(search))
  })

  it("keeps a failed rename editable and supports retry and cancel", async () => {
    const save = vi
      .fn()
      .mockRejectedValueOnce(new Error("Connection lost"))
      .mockResolvedValueOnce(undefined)
    render(<History save={save} />)
    await openHistory()
    await chooseChatAction("Release plan", "Rename chat")
    const dialog = await screen.findByRole("dialog", { name: "Rename chat" })
    fireEvent.input(
      within(dialog).getByRole("textbox", { name: "Chat title" }),
      {
        target: { value: "Revised release" },
      }
    )
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Save changes" })
    )
    expect(await within(dialog).findByRole("alert")).toBeTruthy()
    expect(
      within(dialog).getByRole<HTMLInputElement>("textbox", {
        name: "Chat title",
      }).value
    ).toBe("Revised release")
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Save changes" })
    )
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Rename chat" })).toBeNull()
    )
    expect(save).toHaveBeenCalledTimes(2)
    await chooseChatAction("Release plan", "Rename chat")
    const reopenedDialog = await screen.findByRole("dialog", {
      name: "Rename chat",
    })
    fireEvent.click(
      within(reopenedDialog).getByRole("button", { name: "Cancel" })
    )
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Rename chat" })).toBeNull()
    )
    expect(save).toHaveBeenCalledTimes(2)
  })

  it("cancels deletion and waits for confirmed deletion to finish", async () => {
    const pendingDelete = Promise.withResolvers<void>()
    const remove = vi.fn(() => pendingDelete.promise)
    render(<History remove={remove} />)
    const search = await openHistory()
    await chooseChatAction("Release plan", "Delete chat")
    const firstDialog = await screen.findByRole("alertdialog", {
      name: "Delete chat?",
    })
    fireEvent.click(within(firstDialog).getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    expect(remove).not.toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(search))
    await chooseChatAction("Release plan", "Delete chat")
    const dialog = await screen.findByRole("alertdialog", {
      name: "Delete chat?",
    })
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Delete forever" })
    )
    expect(remove).toHaveBeenCalledWith("release")
    expect(
      screen.getByRole("alertdialog", { name: "Delete chat?" })
    ).toBeTruthy()
    await act(async () => pendingDelete.resolve())
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(search))
  })

  it("retains deletion confirmation after the optimistic list removes its chat", async () => {
    const pendingDelete = Promise.withResolvers<void>()
    const remove = vi
      .fn()
      .mockImplementationOnce(() => pendingDelete.promise)
      .mockResolvedValueOnce(undefined)
    const view = render(<History remove={remove} />)
    await openHistory()
    await chooseChatAction("Release plan", "Delete chat")
    const dialog = await screen.findByRole("alertdialog", {
      name: "Delete chat?",
    })
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Delete forever" })
    )
    view.rerender(
      <History
        remove={remove}
        chats={history.filter((chat) => chat.id !== "release")}
      />
    )
    expect(screen.getByRole("alertdialog", { name: "Delete chat?" })).toBe(
      dialog
    )
    await act(async () => pendingDelete.reject(new Error("Connection lost")))
    expect(await within(dialog).findByRole("alert")).toBeTruthy()
    expect(within(dialog).getByText(/Release plan/)).toBeTruthy()
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Delete forever" })
    )
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    expect(remove).toHaveBeenNthCalledWith(2, "release")
  })

  it("keeps failed deletion open for retry", async () => {
    const remove = vi
      .fn()
      .mockRejectedValueOnce(new Error("Connection lost"))
      .mockResolvedValueOnce(undefined)
    render(<History remove={remove} />)
    await openHistory()
    await chooseChatAction("Release plan", "Delete chat")
    const dialog = await screen.findByRole("alertdialog", {
      name: "Delete chat?",
    })
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Delete forever" })
    )
    expect(await within(dialog).findByRole("alert")).toBeTruthy()
    expect(
      screen.getByRole("alertdialog", { name: "Delete chat?" })
    ).toBeTruthy()
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Delete forever" })
    )
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    expect(remove).toHaveBeenCalledTimes(2)
  })

  it("lets an agent search and open a chat's named actions", async () => {
    render(<History />)
    await openHistory()
    const components = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    for (const entry of components)
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no name`
      ).toBeTruthy()
    expect(components.map((entry) => entry.label)).toContain("Search history")
    expect(components.map((entry) => entry.label)).toContain("Conversations")
    expect(components.map((entry) => entry.label)).toContain(
      "Conversation scroll area"
    )
    expect(components.map((entry) => entry.label)).toContain(
      "Actions for Project research"
    )
    await act(async () => {
      const result = await agent.act({
        steps: [
          {
            ref: "Search history",
            action: "setValue",
            args: ["Project research"],
          },
        ],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })
    expect(screen.getAllByRole("link")).toHaveLength(1)
    expect(
      screen
        .getByRole("link", { name: "Project research" })
        .getAttribute("href")
    ).toBe("/c/project")
    await act(async () => {
      const result = await agent.act({
        steps: [{ ref: "Conversations", action: "focusEdge", args: ["first"] }],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })
    expect(document.activeElement).toBe(
      screen.getByRole("link", { name: "Project research" })
    )
    await act(async () => {
      const result = await agent.act({
        steps: [
          {
            ref: "Actions for Project research",
            action: "setOpen",
            args: [true],
          },
        ],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })
    await screen.findByRole("menuitem", { name: "Rename chat" })
    await act(async () => {
      const result = await agent.act({
        steps: [
          {
            ref: "Actions for Project research",
            action: "press",
            args: ["Rename chat"],
          },
        ],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })
    const dialog = await screen.findByRole("dialog", { name: "Rename chat" })
    expect(
      within(dialog).getByRole<HTMLInputElement>("textbox", {
        name: "Chat title",
      }).value
    ).toBe("Project research")
  })
})
