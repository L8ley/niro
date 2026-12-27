import { UsageLimitError } from "@/lib/api"
import { authenticateRequest } from "@/lib/auth/authenticate-request"
import { MAX_VOICE_RECORDING_BYTES } from "@/lib/config"
import { consumeDailyUsage, releaseDailyUsage } from "@/lib/usage"

export const maxDuration = 60
// Leaves time to give the recording back before maxDuration ends the request.
const TRANSCRIPTION_TIMEOUT_MS = 50_000
const TRANSCRIPTION_MODEL = "openai/gpt-transcribe"

export async function POST(req: Request) {
  try {
    const { userId } = await authenticateRequest()
    if (!userId) {
      return Response.json({ error: "Unauthorized" }, { status: 401 })
    }

    const formData = await req.formData()
    const audioFile = formData.get("audio")

    if (!(audioFile instanceof File) || !audioFile.size) {
      return Response.json(
        { error: "Missing audio recording" },
        { status: 400 }
      )
    }
    if (audioFile.size > MAX_VOICE_RECORDING_BYTES) {
      return Response.json({ error: "Recording is too large" }, { status: 413 })
    }

    const claimedAt = await consumeDailyUsage(userId, "voice")
    try {
      return Response.json({ text: await transcribe(audioFile) })
    } catch (error) {
      await releaseDailyUsage(userId, "voice", claimedAt)
      throw error
    }
  } catch (error) {
    if (error instanceof UsageLimitError) {
      return Response.json(
        { error: error.message, code: error.code, resetAt: error.resetAt },
        { status: 429 }
      )
    }
    console.error("Error in /api/transcribe:", error)
    return Response.json({ error: "Transcription failed" }, { status: 500 })
  }
}

async function transcribe(audioFile: File): Promise<string> {
  const transcriptionRequest = new FormData()
  transcriptionRequest.append("file", audioFile)
  transcriptionRequest.append("model", TRANSCRIPTION_MODEL)

  const response = await fetch(
    "https://openrouter.ai/api/v1/audio/transcriptions",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` },
      body: transcriptionRequest,
      signal: AbortSignal.timeout(TRANSCRIPTION_TIMEOUT_MS),
    }
  )
  if (!response.ok) {
    throw new Error(`OpenRouter transcription failed (${response.status})`)
  }

  const result: unknown = await response.json()
  if (
    !result ||
    typeof result !== "object" ||
    !("text" in result) ||
    typeof result.text !== "string"
  ) {
    throw new Error("OpenRouter returned an invalid transcription")
  }

  return result.text
}
