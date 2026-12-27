import "@/__tests__/ui-sdk-setup"
import { SidebarList } from "@/app/components/layout/sidebar/sidebar-list"
import type { Chat } from "@/lib/chat-store/types"
import { render, screen } from "@testing-library/react"
import type { ComponentProps } from "react"
import { expect, it, vi } from "vitest"

const renderLink = vi.hoisted(() => vi.fn())

vi.mock("next/link", () => ({
  default: ({
    prefetch: _prefetch,
    onNavigate: _onNavigate,
    ...props
  }: ComponentProps<"a"> & { prefetch?: boolean; onNavigate?: () => void }) => {
    renderLink(props.href)
    return <a {...props} />
  },
}))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock("@/lib/chat-store/active-chat/provider", () => ({
  useActiveChat: () => ({ chatId: "chat-2" }),
}))
vi.mock("@/lib/chat-store/chats/provider", () => ({
  useChats: () => ({ updateTitle: vi.fn(), deleteChat: vi.fn() }),
}))

const chat = {
  id: "chat-1",
  title: "Trip ideas",
  project_id: null,
  public: false,
  user_id: "user-1",
  created_at: "2026-11-18T12:00:00Z",
  updated_at: null,
  model: null,
  composio_session_id: null,
} satisfies Chat

it("lists the group's chats in order and highlights the open one", () => {
  render(
    <SidebarList
      title="Today"
      items={[chat, { ...chat, id: "chat-2", title: "Dinner plan" }]}
      currentChatId="chat-2"
    />
  )
  expect(screen.getByRole("heading", { name: "Today" })).toBeTruthy()
  const links = screen.getAllByRole("link")
  expect(links.map((link) => link.textContent)).toEqual([
    "Trip ideas",
    "Dinner plan",
  ])
  expect(links.map((link) => link.getAttribute("href"))).toEqual([
    "/c/chat-1",
    "/c/chat-2",
  ])
  const [closedRow, openRow] = screen.getAllByRole("group")
  expect(openRow.className).not.toBe(closedRow.className)
})

it("renders only the rows a navigation or an update touches", () => {
  const items: Chat[] = ["chat-1", "chat-2", "chat-3"].map((id) => ({
    ...chat,
    id,
  }))
  const { rerender } = render(
    <SidebarList title="Today" items={items} currentChatId="chat-1" />
  )
  renderLink.mockClear()
  rerender(<SidebarList title="Today" items={items} currentChatId="chat-2" />)
  expect(renderLink.mock.calls).toEqual([["/c/chat-1"], ["/c/chat-2"]])

  renderLink.mockClear()
  rerender(
    <SidebarList
      title="Today"
      items={[items[0], items[1], { ...items[2], title: "New title" }]}
      currentChatId="chat-2"
    />
  )
  expect(renderLink.mock.calls).toEqual([["/c/chat-3"]])
})
