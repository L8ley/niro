import { ChatRequestError, UsageLimitError } from "@/lib/api"
import { RetryError } from "ai"
import { z } from "zod"

const providerFailureSchema = z
  .object({
    statusCode: z.number().optional().catch(undefined),
    message: z.string().optional().catch(undefined),
  })
  .catch({})

// The numbers must stand alone. "140288" and "1,402 tokens" aren't a 402.
const KNOWN_FAILURES = [
  {
    status: 401,
    pattern: /invalid x-api-key|authentication_error/i,
    text: "This API key isn't valid. Please check it in settings.",
  },
  {
    status: 402,
    pattern: /(?<!\d[.,])\b402\b(?![.,]\d)|payment|credits/i,
    text: "This request needs more credit or a payment.",
  },
  {
    status: 429,
    pattern: /(?<!\d[.,])\b429\b(?![.,]\d)|rate[ _-]?limit/i,
    text: "Too many requests right now. Please try again later.",
  },
]

export function extractErrorMessage(error: unknown): string {
  if (error instanceof ChatRequestError) return error.message
  const failure =
    typeof error === "object" && error !== null && "error" in error
      ? error.error
      : error
  const { statusCode, message } = providerFailureSchema.parse(
    RetryError.isInstance(failure) ? failure.lastError : failure
  )

  const knownFailure = KNOWN_FAILURES.find(({ status, pattern }) =>
    statusCode === undefined
      ? message !== undefined && pattern.test(message)
      : statusCode === status
  )
  return knownFailure?.text ?? "Something went wrong. Please try again."
}

export function createErrorResponse(cause: unknown): Response {
  if (cause instanceof UsageLimitError) {
    const { message, code, resetAt } = cause
    return Response.json({ error: message, code, resetAt }, { status: 403 })
  }
  if (cause instanceof ChatRequestError) {
    return Response.json(
      { error: cause.message, code: cause.code },
      { status: cause.statusCode }
    )
  }
  return Response.json({ error: "Internal server error" }, { status: 500 })
}
