import { GET } from "@/app/api/models/route"
import { afterEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ getOpenRouterCatalog: vi.fn() }))

vi.mock("@/lib/models", () => ({
  getOpenRouterCatalog: mocks.getOpenRouterCatalog,
}))

afterEach(() => vi.restoreAllMocks())

describe("model catalog endpoint", () => {
  it("returns the validated public catalog", async () => {
    const catalog = [{ id: "openai/gpt-6-luna", name: "OpenAI: GPT-6 Luna" }]
    mocks.getOpenRouterCatalog.mockResolvedValue(catalog)

    const response = await GET()

    expect(response.status).toBe(200)
    expect(response.headers.get("Content-Type")).toContain("application/json")
    expect(await response.json()).toEqual({ data: catalog })
  })

  it("returns a sanitized 503 response when no cached catalog is available", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    mocks.getOpenRouterCatalog.mockRejectedValue(
      new Error("Provider error with sensitive request details")
    )

    const response = await GET()

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({
      error: "Unable to load models. Please try again.",
    })
  })
})
