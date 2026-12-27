import { noFeatures } from "@/__tests__/features"
import "@/__tests__/ui-sdk-setup"
import { Toaster } from "@/components/ui/toast"
import { MAX_VOICE_RECORDING_BYTES } from "@/lib/config"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { toast } from "@ui-sdk/react/toast"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { messageBox, renderComposer } from "./render-composer"

vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ features: noFeatures }),
}))
vi.mock("@/lib/model-store/provider", () => ({
  useModelCatalog: () => ({
    models: [{ id: "model", tools: false }],
    catalogStatus: "ready",
    refreshAll: vi.fn(),
  }),
}))
vi.mock("@/app/components/model-selector/base", () => ({
  ModelSelector: () => null,
}))

const stopTrack = vi.fn()
const getUserMedia = vi.fn()
const transcribe = vi.fn<typeof fetch>()
let recorder: FakeMediaRecorder

class FakeMediaRecorder {
  static isTypeSupported = (type: string) => type === "audio/webm"
  state: RecordingState = "inactive"
  ondataavailable: ((event: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null

  constructor(
    readonly stream: MediaStream,
    readonly options: MediaRecorderOptions
  ) {
    recorder = this
  }

  start() {
    this.state = "recording"
  }

  hear(sound: BlobPart) {
    this.ondataavailable?.({ data: new Blob([sound]) })
  }

  stop() {
    this.state = "inactive"
    this.hear("sound")
    this.onstop?.()
  }
}

beforeEach(() => {
  stopTrack.mockReset()
  transcribe.mockReset()
  getUserMedia.mockReset()
  getUserMedia.mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] })
  vi.stubGlobal("MediaRecorder", FakeMediaRecorder)
  vi.stubGlobal("fetch", transcribe)
  vi.spyOn(console, "error").mockImplementation(() => {})
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  })
})
afterEach(() => {
  toast.dismiss()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
  Reflect.deleteProperty(navigator, "mediaDevices")
})

const renderVoiceComposer = (props: { isUserAuthenticated?: boolean } = {}) =>
  renderComposer({ selectedModel: "model", value: "Remind me to", ...props })

async function startRecording() {
  fireEvent.click(screen.getByRole("button", { name: "Voice input" }))
  return screen.findByRole("button", { name: "Stop recording", pressed: true })
}

function sentRecording(request: number): File {
  const body = transcribe.mock.calls[request][1]?.body
  const recording = body instanceof FormData && body.get("audio")
  if (!(recording instanceof File)) throw new Error("No recording was sent")
  return recording
}

async function failToTranscribe() {
  transcribe.mockResolvedValueOnce(
    Response.json({ error: "Transcription failed" }, { status: 500 })
  )
  fireEvent.click(await startRecording())
  await screen.findByText("Transcription failed.")
  await screen.findByRole("button", { name: "Try again" })
}

it("releases the audio analyser as soon as recording stops", async () => {
  const close = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal(
    "AudioContext",
    class {
      createAnalyser() {
        return {
          fftSize: 2048,
          getFloatTimeDomainData: (samples: Float32Array) => samples.fill(0.2),
        }
      }

      createMediaStreamSource(stream: MediaStream) {
        expect(stream).toBe(recorder.stream)
        return { connect: vi.fn() }
      }

      close = close
    }
  )
  transcribe.mockResolvedValue(Response.json({ text: "water plants" }))
  renderVoiceComposer()
  const stop = await startRecording()
  expect(getUserMedia).toHaveBeenCalledOnce()
  expect(close).not.toHaveBeenCalled()
  fireEvent.click(stop)
  expect(close).toHaveBeenCalledOnce()
  await waitFor(() =>
    expect(messageBox().value).toBe("Remind me to water plants")
  )
})

it("adds the transcription to the draft as it is when the text arrives", async () => {
  const response = Promise.withResolvers<Response>()
  transcribe.mockReturnValue(response.promise)
  renderVoiceComposer()

  fireEvent.click(await startRecording())
  expect(
    await screen.findByRole("button", { name: "Transcribing…" })
  ).toBeTruthy()
  expect(stopTrack).toHaveBeenCalled()
  const [url, init] = transcribe.mock.calls[0]
  expect(url).toBe("/api/transcribe")
  const recording = init?.body instanceof FormData && init.body.get("audio")
  expect(recording).toBeInstanceOf(File)

  fireEvent.input(messageBox(), { target: { value: "Tomorrow, remind me to" } })
  act(() => messageBox().blur())
  await act(async () =>
    response.resolve(Response.json({ text: "water plants" }))
  )

  await waitFor(() =>
    expect(messageBox().value).toBe("Tomorrow, remind me to water plants")
  )
  await waitFor(() => expect(document.activeElement).toBe(messageBox()))
  expect(screen.getByRole("button", { name: "Voice input" })).toBeTruthy()
})

it("says when transcription failed and leaves the draft alone", async () => {
  transcribe.mockResolvedValue(
    Response.json({ error: "Transcription failed" }, { status: 500 })
  )
  render(<Toaster />)
  renderVoiceComposer()

  fireEvent.click(await startRecording())

  expect(await screen.findByText("Transcription failed.")).toBeTruthy()
  expect(messageBox().value).toBe("Remind me to")
  expect(
    await screen.findByRole("button", { name: "Voice input" })
  ).toBeTruthy()
})

it("sends the same recording again when someone retries", async () => {
  render(<Toaster />)
  renderVoiceComposer()
  await failToTranscribe()
  transcribe.mockResolvedValueOnce(Response.json({ text: "water plants" }))

  fireEvent.click(screen.getByRole("button", { name: "Try again" }))

  await waitFor(() =>
    expect(messageBox().value).toBe("Remind me to water plants")
  )
  expect(sentRecording(1)).toBe(sentRecording(0))
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull()
  )
})

it("keeps the recording when a retry fails straight away", async () => {
  render(<Toaster />)
  renderVoiceComposer()
  await failToTranscribe()
  transcribe.mockRejectedValueOnce(new TypeError("Failed to fetch"))

  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  await waitFor(() => expect(transcribe).toHaveBeenCalledTimes(2))
  transcribe.mockResolvedValueOnce(Response.json({ text: "water plants" }))
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }))

  await waitFor(() =>
    expect(messageBox().value).toBe("Remind me to water plants")
  )
  expect(sentRecording(2)).toBe(sentRecording(0))
})

it.each([
  [
    "it is discarded",
    async () => {
      fireEvent.click(screen.getByRole("button", { name: "Discard" }))
    },
  ],
  ["a new recording starts", startRecording],
])("lets go of a failed recording when %s", async (_name, letGo) => {
  render(<Toaster />)
  renderVoiceComposer()
  await failToTranscribe()

  await letGo()

  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull()
  )
  expect(transcribe).toHaveBeenCalledOnce()
})

it("lets go of a failed recording when the page is left", async () => {
  render(<Toaster />)
  const { unmount } = renderVoiceComposer()
  await failToTranscribe()

  unmount()

  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull()
  )
})

it("stops transcribing when the page is left", async () => {
  transcribe.mockReturnValue(new Promise(() => {}))
  const { unmount } = renderVoiceComposer()
  fireEvent.click(await startRecording())
  expect(transcribe.mock.calls[0][1]?.signal?.aborted).toBe(false)

  unmount()

  expect(transcribe.mock.calls[0][1]?.signal?.aborted).toBe(true)
})

it("offers no retry once the daily limit is reached", async () => {
  transcribe.mockResolvedValue(
    Response.json(
      {
        error: "Daily voice input limit reached.",
        code: "DAILY_LIMIT_REACHED",
        resetAt: "2026-12-27T00:00:00.000Z",
      },
      { status: 429 }
    )
  )
  render(<Toaster />)
  renderVoiceComposer()

  fireEvent.click(await startRecording())

  expect(
    await screen.findByText("Daily voice input limit reached.")
  ).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull()
})

it("transcribes what was said once a recording reaches five minutes", async () => {
  vi.useFakeTimers({ toFake: ["Date"] })
  transcribe.mockResolvedValue(Response.json({ text: "a long story" }))
  render(<Toaster />)
  renderVoiceComposer()
  await startRecording()
  expect(recorder.options.audioBitsPerSecond).toBe(32_000)

  vi.advanceTimersByTime(4 * 60 * 1000)
  act(() => recorder.hear("first "))
  expect(transcribe).not.toHaveBeenCalled()
  vi.advanceTimersByTime(60 * 1000)
  act(() => recorder.hear("second "))

  expect(await screen.findByText(/reached the recording limit/)).toBeTruthy()
  await waitFor(() =>
    expect(messageBox().value).toBe("Remind me to a long story")
  )
  expect(sentRecording(0).size).toBe("first second sound".length)
  expect(stopTrack).toHaveBeenCalled()
})

it("sends nothing when no sound was recorded", async () => {
  renderVoiceComposer()
  const stop = await startRecording()
  recorder.hear = () => {}

  fireEvent.click(stop)

  expect(
    await screen.findByRole("button", { name: "Voice input" })
  ).toBeTruthy()
  expect(transcribe).not.toHaveBeenCalled()
})

it("stops before a recording is too big for the server to accept", async () => {
  transcribe.mockResolvedValue(Response.json({ text: "a loud story" }))
  renderVoiceComposer()
  await startRecording()

  act(() => recorder.hear(new Uint8Array(MAX_VOICE_RECORDING_BYTES - 20_000)))

  await waitFor(() =>
    expect(messageBox().value).toBe("Remind me to a loud story")
  )
  expect(sentRecording(0).size).toBeLessThanOrEqual(MAX_VOICE_RECORDING_BYTES)
})

it("releases the microphone without transcribing when the page is left", async () => {
  const { unmount } = renderVoiceComposer()
  await startRecording()

  unmount()

  expect(stopTrack).toHaveBeenCalled()
  expect(transcribe).not.toHaveBeenCalled()
})

it("asks guests to sign in instead of using the microphone", async () => {
  renderVoiceComposer({ isUserAuthenticated: false })

  fireEvent.click(screen.getByRole("button", { name: "Voice input" }))

  expect(
    await screen.findByRole("button", { name: /Continue with Google/ })
  ).toBeTruthy()
  expect(getUserMedia).not.toHaveBeenCalled()
})

it("requests only one recording while waiting for permission", async () => {
  const permission = Promise.withResolvers<MediaStream>()
  getUserMedia.mockReturnValue(permission.promise)
  const { unmount } = renderVoiceComposer()
  const button = screen.getByRole("button", { name: "Voice input" })
  fireEvent.click(button)
  fireEvent.click(button)
  expect(getUserMedia).toHaveBeenCalledTimes(1)
  await act(async () => permission.reject(new Error("Permission denied")))
  expect(
    screen
      .getByRole("button", { name: "Voice input" })
      .hasAttribute("aria-disabled")
  ).toBe(false)
  unmount()
})

it("releases a microphone granted after the page closed", async () => {
  const permission = Promise.withResolvers<{
    getTracks: () => { stop: typeof stopTrack }[]
  }>()
  getUserMedia.mockReturnValue(permission.promise)
  const { unmount } = renderVoiceComposer()
  fireEvent.click(screen.getByRole("button", { name: "Voice input" }))
  unmount()

  await act(async () =>
    permission.resolve({ getTracks: () => [{ stop: stopTrack }] })
  )

  expect(stopTrack).toHaveBeenCalledOnce()
  expect(transcribe).not.toHaveBeenCalled()
})

it.each([{ status: "submitted" } as const, { isUserAuthenticated: false }])(
  "releases a microphone granted after voice input became unavailable with %o",
  async (next) => {
    const permission = Promise.withResolvers<{
      getTracks: () => { stop: typeof stopTrack }[]
    }>()
    getUserMedia.mockReturnValue(permission.promise)
    const { update } = renderVoiceComposer()
    fireEvent.click(screen.getByRole("button", { name: "Voice input" }))
    update(next)
    await act(async () =>
      permission.resolve({ getTracks: () => [{ stop: stopTrack }] })
    )
    expect(stopTrack).toHaveBeenCalledOnce()
    expect(transcribe).not.toHaveBeenCalled()
  }
)

it("keeps Stop recording usable when a reply starts", async () => {
  transcribe.mockResolvedValue(Response.json({ text: "hello" }))
  const { update } = renderVoiceComposer()
  const stop = await startRecording()
  update({ status: "submitted" })
  await act(async () => fireEvent.click(stop))
  expect(stopTrack).toHaveBeenCalledOnce()
})

it("releases an active microphone when signing out", async () => {
  const { update } = renderVoiceComposer()
  await startRecording()
  update({ isUserAuthenticated: false })
  expect(stopTrack).toHaveBeenCalledOnce()
  expect(transcribe).not.toHaveBeenCalled()
  update({ isUserAuthenticated: true })
  expect(screen.getByRole("button", { name: "Voice input" })).toBeTruthy()
})
