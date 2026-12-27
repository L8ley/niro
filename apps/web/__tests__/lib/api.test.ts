import { UsageLimitError } from "@/lib/api"
import { describe, expect, it } from "vitest"

describe("UsageLimitError", () => {
  it("creates error with correct message", () => {
    const error = new UsageLimitError("Daily limit reached")

    expect(error.message).toBe("Daily limit reached")
  })

  it("sets code to DAILY_LIMIT_REACHED", () => {
    const error = new UsageLimitError("Any message")

    expect(error.code).toBe("DAILY_LIMIT_REACHED")
  })

  it("is instance of Error", () => {
    const error = new UsageLimitError("Test")

    expect(error).toBeInstanceOf(Error)
  })

  it("has correct name property", () => {
    const error = new UsageLimitError("Test")

    expect(error.name).toBe("Error")
  })

  it("can be caught as Error", () => {
    expect(() => {
      throw new UsageLimitError("Caught error")
    }).toThrow(Error)
  })

  it("preserves stack trace", () => {
    const error = new UsageLimitError("With stack")

    expect(error.stack).toBeDefined()
    expect(error.stack).toContain("api.test.ts")
  })
})
