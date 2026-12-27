import { createErrorResponse, extractErrorMessage } from "@/app/api/chat/utils"
import { ChatRequestError, UsageLimitError } from "@/lib/api"
import { describe, expect, it } from "vitest"

describe("extractErrorMessage", () => {
  it.each([new Error("Private detail"), "Direct error", null, undefined])(
    "keeps unexpected failures private: %s",
    (error) => {
      expect(extractErrorMessage(error)).toBe(
        "Something went wrong. Please try again."
      )
    }
  )

  it("detects authentication, payment, and rate limit errors from message", () => {
    expect(extractErrorMessage(new Error("invalid x-api-key"))).toContain(
      "API key isn't valid"
    )
    expect(extractErrorMessage(new Error("Error 402: payment"))).toContain(
      "needs more credit or a payment"
    )
    expect(extractErrorMessage(new Error("429 rate limit"))).toContain(
      "Too many requests"
    )
  })

  it("handles AI SDK error objects with statusCode", () => {
    expect(extractErrorMessage({ error: { statusCode: 401 } })).toContain(
      "API key isn't valid"
    )
    expect(extractErrorMessage({ error: { statusCode: 402 } })).toContain(
      "needs more credit or a payment"
    )
    expect(extractErrorMessage({ error: { statusCode: 429 } })).toContain(
      "Too many requests"
    )
  })

  it("keeps responseBody private", () => {
    const error = {
      error: {
        statusCode: 400,
        responseBody: JSON.stringify({ error: { message: "Custom error" } }),
      },
    }
    expect(extractErrorMessage(error)).toBe(
      "Something went wrong. Please try again."
    )
  })

  it("falls back to generic message for unknown errors", () => {
    expect(extractErrorMessage({ something: "unexpected" })).toBe(
      "Something went wrong. Please try again."
    )
  })
})

describe("createErrorResponse", () => {
  it("returns 403 with the UTC reset for a daily message limit", async () => {
    const response = createErrorResponse(
      new UsageLimitError(
        "Daily limit reached",
        new Date("2026-11-18T23:59:00Z")
      )
    )
    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({
      code: "DAILY_LIMIT_REACHED",
      error: "Daily limit reached",
      resetAt: "2026-11-19T00:00:00.000Z",
    })
  })

  it("uses provided statusCode or defaults to 500", () => {
    expect(
      createErrorResponse(new ChatRequestError(429, "Rate limited")).status
    ).toBe(429)
    expect(createErrorResponse({ message: "Unknown error" }).status).toBe(500)
  })

  it("includes error message and code in response body", async () => {
    const response = createErrorResponse(
      new ChatRequestError(400, "Test error", {
        code: "TEST_CODE",
      })
    )

    const body = await response.json()
    expect(body.error).toBe("Test error")
    expect(body.code).toBe("TEST_CODE")
  })
})
