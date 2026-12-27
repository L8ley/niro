import "@/__tests__/ui-sdk-setup"
import { DialogAuth } from "@/app/components/chat/dialog-auth"
import { Header } from "@/app/components/layout/header"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ user: null }),
}))
vi.mock("@/app/components/layout/user-menu", () => ({
  UserMenu: () => null,
}))

const agent = createAgent()
const initialUrl = window.location.href

beforeEach(() => window.history.replaceState(null, "", "/c/guest-chat"))
afterEach(() => window.history.replaceState(null, "", initialUrl))

function GuestChat() {
  const [draft, setDraft] = useState("")

  return (
    <>
      <Header hasSidebar={false} />
      <Textarea aria-label="Message" value={draft} onValueChange={setDraft} />
    </>
  )
}

function ControlledAuth() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>Open authentication</Button>
      <DialogAuth open={open} setOpen={setOpen} />
      <output aria-label="Authentication open">{String(open)}</output>
    </>
  )
}

describe("header authentication", () => {
  it.each(["close button", "Escape"])(
    "preserves the chat and returns focus after closing with %s",
    async (dismissal) => {
      render(<GuestChat />)
      const draft = screen.getByRole<HTMLTextAreaElement>("textbox", {
        name: "Message",
      })
      fireEvent.input(draft, { target: { value: "Keep this draft" } })
      const chatUrl = window.location.href
      const signIn = screen.getByRole("button", { name: "Sign in" })

      fireEvent.click(signIn)

      const dialog = await screen.findByRole("dialog", {
        name: "Sign in to start chatting",
      })
      expect(
        within(dialog).getByRole("link", { name: "Terms of Service" })
      ).toBeTruthy()
      expect(
        within(dialog).getByRole("link", { name: "Privacy Policy" })
      ).toBeTruthy()
      expect(window.location.href).toBe(chatUrl)
      expect(draft.value).toBe("Keep this draft")
      expect(draft.isConnected).toBe(true)

      if (dismissal === "close button") {
        fireEvent.click(within(dialog).getByRole("button", { name: "Close" }))
      } else {
        fireEvent.keyDown(
          within(dialog).getByRole("button", { name: "Continue with Google" }),
          { key: "Escape" }
        )
      }

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
      expect(document.activeElement).toBe(signIn)
      expect(window.location.href).toBe(chatUrl)
      expect(screen.getByRole("textbox", { name: "Message" })).toBe(draft)
      expect(draft.value).toBe("Keep this draft")
    }
  )

  it("lets an agent open the auth dialog through the header button", async () => {
    render(<GuestChat />)

    await act(async () => {
      const result = await agent.act({
        steps: [{ ref: "Sign in", action: "press" }],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })

    expect(
      screen.getByRole("dialog", { name: "Sign in to start chatting" })
    ).toBeTruthy()
    expect(window.location.pathname).toBe("/c/guest-chat")
  })

  it("keeps existing controlled auth dialogs closable", async () => {
    render(<ControlledAuth />)
    fireEvent.click(screen.getByRole("button", { name: "Open authentication" }))
    const dialog = await screen.findByRole("dialog", {
      name: "Sign in to start chatting",
    })
    expect(screen.getByLabelText("Authentication open").textContent).toBe(
      "true"
    )

    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(screen.getByLabelText("Authentication open").textContent).toBe(
      "false"
    )
  })
})
