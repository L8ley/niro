import "@/__tests__/ui-sdk-setup"
import { FeedbackWidget } from "@/app/components/chat/feedback-widget"
import { MotionConfigProvider } from "@/components/motion-config-provider"
import { Toaster } from "@/components/ui/toast"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { toast } from "@ui-sdk/react/toast"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const db = vi.hoisted(() => ({ from: vi.fn(), insert: vi.fn() }))
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ from: db.from }),
}))

const SELF_CLOSE_TIMEOUT_MS = 8_000
const THANKS_DURATION_MS = 2_500

beforeEach(() => {
  db.from.mockReset().mockReturnValue({ insert: db.insert })
  db.insert.mockReset()
})
afterEach(() => act(() => toast.dismiss()))

const messageBox = () =>
  screen.findByRole<HTMLTextAreaElement>("textbox", {
    name: "Feedback message",
  })
const submitButton = () =>
  screen.getByRole<HTMLButtonElement>("button", { name: "Submit feedback" })

async function openFeedback() {
  fireEvent.click(screen.getByRole("button", { name: "Help" }))
  return messageBox()
}

function renderWidget() {
  render(
    <MotionConfigProvider>
      <Toaster />
      <FeedbackWidget authUserId="user" />
    </MotionConfigProvider>
  )
}

it(
  "saves the message once, then closes itself and starts empty next time",
  async () => {
    const saved = Promise.withResolvers<{ error: null }>()
    db.insert.mockReturnValue(saved.promise)
    renderWidget()
    const message = await openFeedback()
    expect(submitButton().disabled).toBe(true)
    fireEvent.input(message, { target: { value: "   " } })
    expect(submitButton().disabled).toBe(true)

    fireEvent.input(message, { target: { value: "Bigger text, please" } })
    fireEvent.click(submitButton())
    await waitFor(() => expect(submitButton().disabled).toBe(true))
    expect(submitButton().textContent).toContain("Sending…")
    expect(message.disabled).toBe(true)
    fireEvent.click(submitButton())
    expect(db.from).toHaveBeenCalledExactlyOnceWith("feedback")
    expect(db.insert).toHaveBeenCalledExactlyOnceWith({
      message: "Bigger text, please",
      user_id: "user",
    })

    saved.resolve({ error: null })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull(), {
      timeout: SELF_CLOSE_TIMEOUT_MS,
    })
    expect((await openFeedback()).value).toBe("")
  },
  SELF_CLOSE_TIMEOUT_MS * 2
)

it(
  "announces the thank-you, and closing it early leaves the next one open",
  async () => {
    db.insert.mockResolvedValue({ error: null })
    renderWidget()
    fireEvent.input(await openFeedback(), { target: { value: "Bigger text" } })
    fireEvent.click(submitButton())

    const thanks = await screen.findByText("Thanks for your feedback")
    const announcement = thanks.closest<HTMLElement>('[role="status"]')
    if (!announcement) throw new Error("The thank-you isn't announced")
    await waitFor(() => expect(document.activeElement).toBe(announcement))
    fireEvent.keyDown(announcement, { key: "Escape" })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())

    await openFeedback()
    await act(
      () =>
        new Promise((resolve) => setTimeout(resolve, THANKS_DURATION_MS + 100))
    )
    expect(screen.getByRole("dialog", { name: "Feedback" })).toBeTruthy()
  },
  SELF_CLOSE_TIMEOUT_MS
)

it.each([
  [
    "the database refuses it",
    () => Promise.resolve({ error: { code: "42501", message: "denied" } }),
  ],
  ["the request fails", () => Promise.reject(new Error("Offline"))],
])("keeps the message for another try when %s", async (_, fail) => {
  db.insert.mockImplementationOnce(fail)
  renderWidget()
  const message = await openFeedback()
  fireEvent.input(message, { target: { value: "Bigger text, please" } })
  fireEvent.click(submitButton())

  await waitFor(() =>
    expect(
      document.querySelector('[data-type="error"]')?.textContent
    ).toContain("Couldn't send your feedback")
  )
  await waitFor(() => expect(submitButton().disabled).toBe(false))
  expect((await messageBox()).value).toBe("Bigger text, please")

  db.insert.mockResolvedValueOnce({ error: null })
  fireEvent.click(submitButton())
  await waitFor(() => expect(db.insert).toHaveBeenCalledTimes(2))
})
