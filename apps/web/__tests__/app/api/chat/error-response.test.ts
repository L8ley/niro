import { createErrorResponse, extractErrorMessage } from "@/app/api/chat/utils"
import { ChatRequestError, UsageLimitError } from "@/lib/api"
import { APICallError, RetryError } from "ai"
import { expect, it } from "vitest"

function providerError(statusCode: number, message: string) {
  return new APICallError({
    message,
    statusCode,
    url: "https://openrouter.test/chat/completions",
    requestBodyValues: {},
  })
}

it("labels a request error that has no code of its own", async () => {
  const response = createErrorResponse(
    new ChatRequestError(404, "Chat not found.")
  )

  expect(response.status).toBe(404)
  expect(await response.json()).toEqual({
    error: "Chat not found.",
    code: "REQUEST_ERROR",
  })
})

it.each([
  ["an Error", new Error("secret detail")],
  ["a provider error", providerError(500, "secret detail")],
  ["an arbitrary status", { statusCode: 503, message: "secret detail" }],
  ["a thrown string", "secret detail"],
  ["nothing", undefined],
  ["a success status", { statusCode: 200, message: "secret detail" }],
  ["an unexpected code", { code: 42, message: "secret detail" }],
])("answers 500 without details for %s", async (_name, cause) => {
  const response = createErrorResponse(cause)
  const body = await response.json()

  expect(response.status).toBe(500)
  expect(body.error).toEqual(expect.any(String))
  expect(body.error).not.toContain("secret detail")
})

it.each([
  ["isn't JSON", "<html>Bad gateway</html>"],
  ["has no message", JSON.stringify({ error: {} })],
])("hides the provider error when its body %s", (_name, responseBody) => {
  expect(
    extractErrorMessage({
      error: { statusCode: 502, message: "Upstream failed", responseBody },
    })
  ).toBe("Something went wrong. Please try again.")
})

it.each([
  [401, "User not found.", "invalid x-api-key"],
  [402, "Provider returned error", "payment"],
  [429, "Provider returned error", "rate limit"],
])(
  "explains a %i from the provider whatever its message says",
  (statusCode, message, telltaleMessage) => {
    const explanation = extractErrorMessage(new Error(telltaleMessage))
    const error = providerError(statusCode, message)

    expect(explanation).not.toBe(telltaleMessage)
    expect(extractErrorMessage(error)).toBe(explanation)
    expect(extractErrorMessage({ error })).toBe(explanation)
    expect(
      extractErrorMessage(
        new RetryError({
          message: `Failed after 3 attempts. Last error: ${message}`,
          reason: "maxRetriesExceeded",
          errors: [providerError(500, "Overloaded"), error],
        })
      )
    ).toBe(explanation)
  }
)

it("trusts the status over a number in the message", () => {
  const message = "This model can't generate 402 images."

  expect(extractErrorMessage(providerError(400, message))).toBe(
    "Something went wrong. Please try again."
  )
})

it.each([
  "The maximum context length is 140288 tokens.",
  "The maximum context length is 1,402 tokens.",
  "The request took 0.429 seconds.",
  "The request had 429,000 tokens.",
])("doesn't read a status into a longer number: %s", (message) => {
  expect(extractErrorMessage(new Error(message))).toBe(
    "Something went wrong. Please try again."
  )
})

it("answers the daily limit with 403 whatever its status says", async () => {
  const response = createErrorResponse(
    Object.assign(new UsageLimitError("Limit reached"), { statusCode: 429 })
  )

  expect(response.status).toBe(403)
  expect(await response.json()).toEqual({
    error: "Limit reached",
    code: "DAILY_LIMIT_REACHED",
    resetAt: expect.any(String),
  })
})
