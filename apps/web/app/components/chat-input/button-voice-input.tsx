"use client"

import { showUsageLimitToast } from "@/app/components/chat/usage-limit-notice"
import { TooltipContent } from "@/components/ui/tooltip"
import { MAX_VOICE_RECORDING_BYTES } from "@/lib/config"
import { dailyLimitNoticeSchema } from "@/lib/daily-usage"
import { CircleNotch, Microphone, Stop } from "@phosphor-icons/react"
import { Popover, PopoverTrigger } from "@ui-sdk/react/popover"
import { toast } from "@ui-sdk/react/toast"
import { Tooltip, TooltipTrigger } from "@ui-sdk/react/tooltip"
import { useReducedMotion } from "motion/react"
import { useEffect, useRef, useState } from "react"
import { PopoverContentAuth } from "./popover-content-auth"
import { RecordingWaveform } from "./recording-waveform"
import { RoundButton } from "./round-button"

type ButtonVoiceInputProps = {
  onTranscription: (text: string) => void
  isUserAuthenticated: boolean
  disabled?: boolean
}

type RecordingState =
  | { status: "idle" | "transcribing" }
  | { status: "recording"; stream: MediaStream }

const AUDIO_TYPES = ["audio/webm", "audio/mp4"]
// Plenty for speech, and a quarter of what browsers use by default.
const AUDIO_BITS_PER_SECOND = 32_000
const MAX_RECORDING_MS = 5 * 60 * 1000
// The recorder still delivers up to a second of audio after it is told to stop.
const FULL_RECORDING_BYTES = MAX_VOICE_RECORDING_BYTES - 100_000
const RETRY_TOAST_ID = "voice-input-retry"

const BUTTON_CONTENT = {
  idle: { label: "Voice input", icon: <Microphone aria-hidden /> },
  recording: {
    label: "Stop recording",
    icon: <Stop aria-hidden weight="fill" />,
  },
  transcribing: {
    label: "Transcribing…",
    icon: (
      <CircleNotch
        aria-hidden
        className="animate-spin motion-reduce:animate-none"
      />
    ),
  },
} satisfies Record<
  RecordingState["status"],
  { label: string; icon: React.ReactNode }
>

export function ButtonVoiceInput({
  onTranscription,
  isUserAuthenticated,
  disabled,
}: ButtonVoiceInputProps) {
  const [recording, setRecording] = useState<RecordingState>({ status: "idle" })
  const shouldReduceMotion = useReducedMotion()
  const permission = useRef<"pending" | "cancelled" | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const transcriptionRequest = useRef<AbortController | null>(null)
  const onTranscriptionRef = useRef(onTranscription)

  useEffect(() => {
    onTranscriptionRef.current = onTranscription
  }, [onTranscription])

  useEffect(() => {
    if (disabled && permission.current) permission.current = "cancelled"
  }, [disabled])

  useEffect(() => {
    if (!isUserAuthenticated) setRecording({ status: "idle" })
    return () => {
      if (permission.current) permission.current = "cancelled"
      transcriptionRequest.current?.abort()
      toast.dismiss(RETRY_TOAST_ID)
      const recorder = mediaRecorderRef.current
      if (!recorder) return
      mediaRecorderRef.current = null
      recorder.onstop = null
      if (recorder.state !== "inactive") recorder.stop()
      recorder.stream.getTracks().forEach((track) => track.stop())
    }
  }, [isUserAuthenticated])

  async function transcribe(audio: File) {
    const request = new AbortController()
    transcriptionRequest.current = request
    setRecording({ status: "transcribing" })

    try {
      const formData = new FormData()
      formData.append("audio", audio)

      const response = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
        signal: request.signal,
      })
      const result: { text?: string } = await response.json()

      const limitNotice = dailyLimitNoticeSchema.safeParse(result)
      if (limitNotice.success) {
        showUsageLimitToast(limitNotice.data)
        return
      }
      if (!response.ok) {
        throw new Error(`Transcription answered ${response.status}`)
      }
      if (result.text) onTranscriptionRef.current(result.text)
    } catch (error) {
      if (request.signal.aborted) return
      console.error("Couldn't transcribe the recording:", error)
      toast.error("Transcription failed.", {
        id: RETRY_TOAST_ID,
        duration: Infinity,
        action: {
          label: "Try again",
          onAction: () => void transcribe(audio),
        },
        cancel: { label: "Discard" },
      })
    } finally {
      setRecording({ status: "idle" })
    }
  }

  async function handleClick() {
    if (permission.current) return
    if (recording.status === "recording") {
      mediaRecorderRef.current?.stop()
      return
    }

    if (
      typeof MediaRecorder === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      toast.error("Voice input is not supported in this browser.")
      return
    }

    const mimeType = AUDIO_TYPES.find((type) =>
      MediaRecorder.isTypeSupported(type)
    )
    if (!mimeType) {
      toast.error("Voice input is not supported in this browser.")
      return
    }

    let stream: MediaStream | undefined
    try {
      permission.current = "pending"
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (permission.current !== "pending") {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      const recorder = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond: AUDIO_BITS_PER_SECOND,
      })
      const chunks: Blob[] = []
      const startedAt = Date.now()
      let size = 0

      toast.dismiss(RETRY_TOAST_ID)
      mediaRecorderRef.current = recorder
      recorder.ondataavailable = ({ data }) => {
        if (!data.size) return
        chunks.push(data)
        size += data.size
        const isFull =
          size >= FULL_RECORDING_BYTES ||
          Date.now() - startedAt >= MAX_RECORDING_MS
        if (isFull && recorder.state === "recording") {
          recorder.stop()
          toast.info(
            "You reached the recording limit. Transcribing what you said."
          )
        }
      }
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach((track) => track.stop())
        mediaRecorderRef.current = null
        if (!size) {
          setRecording({ status: "idle" })
          return
        }
        const extension = mimeType === "audio/mp4" ? "mp4" : "webm"
        void transcribe(
          new File(chunks, `recording.${extension}`, { type: mimeType })
        )
      }
      recorder.start(1000)
      setRecording({ status: "recording", stream })
    } catch {
      stream?.getTracks().forEach((track) => track.stop())
      if (permission.current !== "pending") return
      mediaRecorderRef.current = null
      setRecording({ status: "idle" })
      toast.error("Could not access microphone. Please check permissions.")
    } finally {
      permission.current = null
    }
  }

  if (!isUserAuthenticated) {
    return (
      <Popover>
        <Tooltip>
          <TooltipTrigger
            render={
              <PopoverTrigger
                render={
                  <RoundButton aria-label="Voice input">
                    <Microphone aria-hidden />
                  </RoundButton>
                }
              />
            }
          />
          <TooltipContent>Voice input</TooltipContent>
        </Tooltip>
        <PopoverContentAuth />
      </Popover>
    )
  }

  const { label, icon } = BUTTON_CONTENT[recording.status]

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <RoundButton
            aria-label={label}
            aria-pressed={recording.status === "recording"}
            disabled={
              recording.status === "transcribing" ||
              (disabled && recording.status === "idle")
            }
            focusableWhenDisabled
            onClick={handleClick}
            className="aria-pressed:border-destructive/30 aria-pressed:bg-destructive/10 aria-pressed:text-destructive dark:aria-pressed:border-destructive/30 dark:aria-pressed:bg-destructive/25 w-auto gap-0 px-[9px]"
          >
            <span
              aria-hidden
              className="w-0 overflow-hidden has-[>span]:w-12 motion-safe:transition-[width] motion-safe:duration-(--motion-standard) motion-safe:ease-out"
            >
              {recording.status === "recording" && !shouldReduceMotion && (
                <RecordingWaveform stream={recording.stream} />
              )}
            </span>
            {icon}
          </RoundButton>
        }
      />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
