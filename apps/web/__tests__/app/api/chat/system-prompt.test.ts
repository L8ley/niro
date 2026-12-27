import { createSystemPrompt } from "@/app/api/chat/system-prompt"
import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

describe("createSystemPrompt", () => {
  it("includes only server-enabled instructions", () => {
    const prompt = createSystemPrompt({
      enableSearch: true,
      enableConnectors: false,
      enableImageGeneration: true,
      memoryContext: "  Remember the user's timezone.  ",
    })

    expect(prompt).toContain("You are Niro")
    expect(prompt).toContain("webSearch")
    expect(prompt).toContain(new Date().toISOString().slice(0, 10))
    expect(prompt).not.toContain("connected services")
    expect(prompt).toContain("generateImage")
    expect(prompt).toContain("\n\nRemember the user's timezone.")
  })
})
