import "@/__tests__/ui-sdk-setup"
import { MessageAssistant } from "@/app/components/chat/message-assistant"
import { useFileUpload } from "@/app/components/chat/use-file-upload"
import { Toaster } from "@/components/ui/toast"
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react"
import { toast } from "@ui-sdk/react/toast"
import { afterEach, expect, it, vi } from "vitest"

vi.mock("@/lib/user-preference-store/provider", () => ({
  useUserPreferences: () => ({ preferences: { showToolInvocations: false } }),
}))

const originalUrl = window.location.href
const resetAt = "2030-11-19T00:00:00.000Z"
const chatUrl = "/c/chat-1?keep=yes#latest"
const usageUrl = "/c/chat-1?keep=yes&settings=usage#latest"

afterEach(() => {
  toast.dismiss()
  vi.unstubAllGlobals()
  window.history.replaceState(null, "", originalUrl)
})

it("shows an upload-limit notice with a reset time and opens Usage in the same chat", async () => {
  window.history.replaceState(null, "", chatUrl)
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json(
        {
          error: "Daily file upload limit reached",
          code: "DAILY_FILE_LIMIT_REACHED",
          resetAt,
        },
        { status: 429 }
      )
    )
  )
  render(<Toaster />)
  const { result } = renderHook(() => useFileUpload())
  act(() => result.current.handleFileUpload([new File(["one"], "file.txt")]))
  await act(async () =>
    expect(await result.current.handleFileUploads("chat-1")).toBeNull()
  )

  expect(screen.getByText("Daily file upload limit reached")).toBeTruthy()
  const localResetTime = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(resetAt))
  expect(screen.getByText(`Resets ${localResetTime}`)).toBeTruthy()
  const link = screen.getByRole("link", { name: "View usage" })
  expect(link.getAttribute("href")).toBe(usageUrl)
  expect(fireEvent.click(link)).toBe(false)
  expect(
    window.location.pathname + window.location.search + window.location.hash
  ).toBe(usageUrl)
})

it("renders a reset time and Usage link for an image limit even with tool details hidden", () => {
  window.history.replaceState(null, "", chatUrl)
  const { container } = render(
    <MessageAssistant
      messageId="message-1"
      parts={[
        {
          type: "tool-generateImage",
          toolCallId: "image-1",
          state: "output-available",
          input: { prompt: "A watercolor" },
          output: {
            code: "DAILY_LIMIT_REACHED",
            error: "Daily image generation limit reached.",
            resetAt,
          },
        },
      ]}
    >
      {""}
    </MessageAssistant>
  )

  expect(screen.getByText("Daily image generation limit reached.")).toBeTruthy()
  expect(container.querySelector("time")?.dateTime).toBe(resetAt)
  const link = screen.getByRole("link", { name: "View usage" })
  expect(link.getAttribute("href")).toBe(usageUrl)
  expect(fireEvent.click(link)).toBe(false)
  expect(
    window.location.pathname + window.location.search + window.location.hash
  ).toBe(usageUrl)
})
