import "@/__tests__/ui-sdk-setup"
import { DialogPublish } from "@/app/components/layout/dialog-publish"
import { Toaster } from "@/components/ui/toast"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { toast } from "@ui-sdk/react/toast"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  chat: {
    id: "one",
    title: "Budget",
    public: false,
    project_id: null as string | null,
    hasMessages: true,
  },
  refresh: vi.fn(),
}))
vi.mock("@/lib/chat-store/active-chat/provider", () => ({
  useActiveChat: () => ({ chatId: "one" }),
}))
vi.mock("@/lib/chat-store/chats/provider", () => ({
  useChats: () => ({ chats: [state.chat], refresh: state.refresh }),
}))
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () => ({ limit: async () => ({ data: [], error: null }) }),
        }),
      }),
      update: () => ({
        eq: () => ({
          select: () => ({
            single: async () => ({ data: null, error: new Error("Offline") }),
          }),
        }),
      }),
    }),
  }),
}))

beforeEach(() => {
  Object.assign(state.chat, {
    public: false,
    project_id: null,
    hasMessages: true,
  })
  state.refresh.mockReset()
})
afterEach(() => {
  act(() => toast.dismiss())
  vi.unstubAllGlobals()
})

function renderSharing() {
  return render(
    <>
      <Toaster />
      <DialogPublish />
    </>
  )
}

it("copies the public link and shares it on X", async () => {
  state.chat.public = true
  const writeText = vi.fn(async () => {})
  const openWindow = vi.fn()
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } })
  vi.stubGlobal("open", openWindow)
  const link = `${window.location.origin}/share/one`

  renderSharing()
  fireEvent.click(screen.getByRole("button", { name: "Manage public link" }))
  fireEvent.click(await screen.findByRole("button", { name: "Copy link" }))
  expect(await screen.findByText("Link copied")).toBeTruthy()
  expect(writeText).toHaveBeenCalledExactlyOnceWith(link)

  fireEvent.click(screen.getByRole("button", { name: "Share on X" }))
  const shared = new URL(String(openWindow.mock.calls[0]?.[0]))
  expect(shared.hostname).toBe("x.com")
  expect(shared.searchParams.get("url")).toBe(link)
})

it("keeps the chat private and says so when publishing fails", async () => {
  renderSharing()
  fireEvent.click(screen.getByRole("button", { name: "Share chat" }))
  fireEvent.click(
    await screen.findByRole("button", { name: "Create public link" })
  )
  expect(await screen.findByText("Couldn't update chat sharing.")).toBeTruthy()
  expect(state.refresh).not.toHaveBeenCalled()
  expect(
    screen.getByRole<HTMLButtonElement>("button", {
      name: "Create public link",
    }).disabled
  ).toBe(false)
  expect(screen.queryByRole("textbox", { name: "Public link" })).toBeNull()
})

it("offers sharing only once a chat has messages, but always lets a public one be managed", () => {
  state.chat.hasMessages = false
  const view = renderSharing()
  expect(screen.queryByRole("button", { name: "Share chat" })).toBeNull()
  view.unmount()

  Object.assign(state.chat, { public: true, project_id: "project" })
  renderSharing()
  expect(
    screen.getByRole("button", { name: "Manage public link" })
  ).toBeTruthy()
})
