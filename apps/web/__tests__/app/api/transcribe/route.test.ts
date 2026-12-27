import { maxDuration, POST } from "@/app/api/transcribe/route"
import { UsageLimitError } from "@/lib/api"
import { MAX_VOICE_RECORDING_BYTES } from "@/lib/config"
import { consumeDailyUsage, releaseDailyUsage } from "@/lib/usage"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  authenticateRequest: vi.fn(),
  fetch: vi.fn(),
}))

vi.mock("@/lib/auth/authenticate-request", () => ({
  authenticateRequest: mocks.authenticateRequest,
}))
vi.mock("@/lib/usage", () => ({
  consumeDailyUsage: vi.fn(),
  releaseDailyUsage: vi.fn(),
}))

const claimedAt = "2026-12-12T23:59:59Z"
const recording = () =>
  new File(["audio"], "recording.webm", { type: "audio/webm" })

function requestWith(file?: File): Request {
  const formData = new FormData()
  if (file) formData.append("audio", file)
  return { formData: async () => formData } as unknown as Request
}

describe("POST /api/transcribe", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv("OPENROUTER_API_KEY", "test-key")
    vi.stubGlobal("fetch", mocks.fetch)
    vi.spyOn(console, "error").mockImplementation(() => {})
    mocks.authenticateRequest.mockResolvedValue({ userId: "user-1" })
    vi.mocked(consumeDailyUsage).mockResolvedValue(claimedAt)
  })

  it("rejects recordings over the Vercel upload limit", async () => {
    const file = new File(["audio"], "recording.webm", {
      type: "audio/webm",
    })
    Object.defineProperty(file, "size", {
      value: MAX_VOICE_RECORDING_BYTES + 1,
    })

    const response = await POST(requestWith(file))

    expect(response.status).toBe(413)
    expect(consumeDailyUsage).not.toHaveBeenCalled()
    expect(mocks.fetch).not.toHaveBeenCalled()
  })

  it("transcribes a valid recording", async () => {
    const bytes = new Uint8Array([1, 2, 3])
    const file = new File([bytes], "recording.webm", {
      type: "audio/webm",
    })
    mocks.fetch.mockResolvedValue(Response.json({ text: "Hello world" }))

    const response = await POST(requestWith(file))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ text: "Hello world" })
    expect(mocks.fetch).toHaveBeenCalledOnce()

    const [url, options] = mocks.fetch.mock.calls[0]
    const body = options.body as FormData
    expect(url).toBe("https://openrouter.ai/api/v1/audio/transcriptions")
    expect(options).toMatchObject({
      method: "POST",
      headers: { Authorization: "Bearer test-key" },
    })
    expect(body.get("file")).toBe(file)
    expect(body.get("model")).toBe("openai/gpt-transcribe")
    expect(consumeDailyUsage).toHaveBeenCalledExactlyOnceWith("user-1", "voice")
    expect(releaseDailyUsage).not.toHaveBeenCalled()
  })

  it("stops before OpenRouter once the daily limit is reached", async () => {
    vi.mocked(consumeDailyUsage).mockRejectedValueOnce(
      new UsageLimitError(
        "Daily voice input limit reached.",
        new Date("2026-11-18T23:59:00Z")
      )
    )

    const response = await POST(requestWith(recording()))

    expect(response.status).toBe(429)
    expect(await response.json()).toEqual({
      error: "Daily voice input limit reached.",
      code: "DAILY_LIMIT_REACHED",
      resetAt: "2026-11-19T00:00:00.000Z",
    })
    expect(mocks.fetch).not.toHaveBeenCalled()
  })

  it.each([
    ["fails", () => new Response(null, { status: 500 })],
    ["answers without text", () => Response.json({})],
  ])("returns the recording when OpenRouter %s", async (_name, answer) => {
    mocks.fetch.mockResolvedValue(answer())

    const response = await POST(requestWith(recording()))

    expect(response.status).toBe(500)
    expect(releaseDailyUsage).toHaveBeenCalledExactlyOnceWith(
      "user-1",
      "voice",
      claimedAt
    )
  })

  it("gives up on OpenRouter before the request's own time limit", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout")
    timeout.mockReturnValue(AbortSignal.abort())
    mocks.fetch.mockImplementation(async (_url, { signal }: RequestInit) => {
      signal?.throwIfAborted()
      return Response.json({ text: "Too late" })
    })

    const response = await POST(requestWith(recording()))

    expect(response.status).toBe(500)
    expect(timeout.mock.calls[0][0]).toBeLessThan(maxDuration * 1000)
    expect(releaseDailyUsage).toHaveBeenCalledExactlyOnceWith(
      "user-1",
      "voice",
      claimedAt
    )
    timeout.mockRestore()
  })
})
