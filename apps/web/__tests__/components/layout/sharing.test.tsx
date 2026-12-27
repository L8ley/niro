import "@/__tests__/ui-sdk-setup"
import { DialogPublish } from "@/app/components/layout/dialog-publish"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  chat: {
    id: "one",
    title: "Budget",
    public: false,
    project_id: null as string | null,
  },
  update: vi.fn(),
}))
vi.mock("@/lib/chat-store/active-chat/provider", () => ({
  useActiveChat: () => ({ chatId: "one" }),
}))
vi.mock("@/lib/chat-store/chats/provider", () => ({
  useChats: () => ({ chats: [state.chat], refresh: async () => {} }),
}))
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => ({
      update: state.update,
      select: () => ({
        eq: () => ({
          order: () => ({
            limit: async () => ({ data: [{ content: "Budget details" }] }),
          }),
        }),
      }),
    }),
  }),
}))

it("requires confirmation, lets the owner revoke access and blocks private project sharing", async () => {
  state.update.mockImplementation((value: { public: boolean }) => ({
    eq: () => ({
      select: () => ({
        single: async () => {
          state.chat.public = value.public
          return { data: state.chat, error: null }
        },
      }),
    }),
  }))
  const agent = createAgent()
  const view = render(<DialogPublish />)
  await act(async () => {
    const dialog = agent
      .snapshot()
      .find(
        (entry) => entry.component === "dialog" && entry.label === "Share chat"
      )
    if (!dialog) throw new Error("Missing share dialog")
    const opened = await agent.act({
      steps: [{ ref: dialog.ref, action: "setOpen", args: [true] }],
    })
    expect(opened.ok, opened.error?.message).toBe(true)
  })
  expect(await screen.findByText("Budget details")).toBeTruthy()
  expect(screen.queryByRole("textbox", { name: "Public link" })).toBeNull()
  fireEvent.click(await screen.findByRole("button", { name: "Cancel" }))
  expect(state.update).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole("button", { name: "Share chat" }))
  fireEvent.click(
    await screen.findByRole("button", { name: "Create public link" })
  )
  expect(await screen.findByRole("button", { name: "Copy link" })).toBeTruthy()
  const link = await screen.findByRole("textbox", { name: "Public link" })
  const url = new URL("/share/one", window.location.origin).href
  expect(link.hasAttribute("readonly")).toBe(true)
  expect(link.getAttribute("value")).toBe(url)
  expect(
    screen.getByRole("link", { name: /view page/i }).getAttribute("href")
  ).toBe(url)
  expect(screen.getByRole("button", { name: "Share on X" })).toBeTruthy()
  expect(screen.queryByText("Budget details")).toBeNull()
  expect(state.chat.public).toBe(true)
  fireEvent.click(screen.getByRole("button", { name: "Make private" }))
  await waitFor(() => expect(state.chat.public).toBe(false))
  state.chat.project_id = "project"
  view.rerender(<DialogPublish />)
  expect(screen.queryByRole("button", { name: "Share chat" })).toBeNull()
})
