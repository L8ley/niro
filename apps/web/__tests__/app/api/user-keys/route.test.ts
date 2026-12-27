import { DELETE, POST } from "@/app/api/user-keys/route"
import { createClient } from "@/lib/supabase/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}))

vi.mock("@/lib/encryption", () => ({
  encryptKey: vi.fn(() => ({ encrypted: "encrypted-key", iv: "test-iv" })),
}))

function createMockRequest(body: unknown, method = "POST"): Request {
  return new Request("http://localhost/api/user-keys", {
    method,
    body: JSON.stringify(body),
  })
}

function createMockSupabase(
  overrides: {
    userId?: string | null
    isAnonymous?: boolean
    selectData?: unknown
    upsertError?: Error | null
    deleteError?: Error | null
  } = {}
) {
  const {
    userId = "user-123",
    isAnonymous = false,
    selectData = null,
    upsertError = null,
    deleteError = null,
  } = overrides

  return {
    auth: {
      getClaims: vi.fn(() =>
        Promise.resolve({
          data: userId
            ? { claims: { sub: userId, is_anonymous: isAnonymous } }
            : null,
        })
      ),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(() =>
              Promise.resolve({ data: selectData, error: null })
            ),
          })),
        })),
      })),
      upsert: vi.fn(() => Promise.resolve({ error: upsertError })),
      delete: vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => Promise.resolve({ error: deleteError })),
        })),
      })),
    })),
  }
}

describe("POST /api/user-keys", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("saves a new API key successfully", async () => {
    vi.mocked(createClient).mockResolvedValue(
      createMockSupabase({ selectData: null }) as never
    )

    const response = await POST(
      createMockRequest({ provider: "openrouter", apiKey: "sk-test-key" })
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.success).toBe(true)
    expect(body.isNewKey).toBe(true)
    expect(body.message).toBe("API key saved")
  })

  it("updates an existing API key", async () => {
    vi.mocked(createClient).mockResolvedValue(
      createMockSupabase({ selectData: { provider: "openrouter" } }) as never
    )

    const response = await POST(
      createMockRequest({ provider: "openrouter", apiKey: "sk-new-key" })
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.success).toBe(true)
    expect(body.isNewKey).toBe(false)
    expect(body.message).toBe("API key updated")
  })

  it.each([
    ["invalid provider", { provider: "invalid", apiKey: "sk-test" }],
    ["missing API key", { provider: "openrouter" }],
  ])("returns 400 for %s", async (_description, payload) => {
    vi.mocked(createClient).mockResolvedValue(createMockSupabase() as never)

    const response = await POST(createMockRequest(payload))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.error).toBe("Invalid provider or API key")
  })

  it("returns 401 for unauthenticated user", async () => {
    vi.mocked(createClient).mockResolvedValue(
      createMockSupabase({ userId: null }) as never
    )

    const response = await POST(
      createMockRequest({ provider: "openrouter", apiKey: "sk-test" })
    )
    const body = await response.json()

    expect(response.status).toBe(401)
    expect(body.error).toBe("Unauthorized")
  })

  it("returns 401 for an anonymous session", async () => {
    vi.mocked(createClient).mockResolvedValue(
      createMockSupabase({ isAnonymous: true }) as never
    )

    const response = await POST(
      createMockRequest({ provider: "openrouter", apiKey: "sk-test" })
    )

    expect(response.status).toBe(401)
  })

  it("returns 400 for an unreadable body", async () => {
    vi.mocked(createClient).mockResolvedValue(createMockSupabase() as never)

    const response = await POST(
      new Request("http://localhost/api/user-keys", {
        method: "POST",
        body: "{",
      })
    )

    expect(response.status).toBe(400)
  })

  it("returns 500 when upsert fails", async () => {
    vi.mocked(createClient).mockResolvedValue(
      createMockSupabase({ upsertError: new Error("DB error") }) as never
    )

    const response = await POST(
      createMockRequest({ provider: "openrouter", apiKey: "sk-test" })
    )
    const body = await response.json()

    expect(response.status).toBe(500)
    expect(body.error).toBe("Failed to save API key")
  })

  it("keeps the encrypted key out of the log when saving fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const upsertError = Object.assign(new Error("Row refused"), {
      details: "Failing row contains (encrypted-key, test-iv)",
    })
    vi.mocked(createClient).mockResolvedValue(
      createMockSupabase({ upsertError }) as never
    )

    await POST(createMockRequest({ provider: "openrouter", apiKey: "sk-test" }))

    const logged = JSON.stringify(log.mock.calls)
    log.mockRestore()
    expect(logged).toContain("Row refused")
    expect(logged).not.toContain("encrypted-key")
    expect(logged).not.toContain("test-iv")
  })
})

describe("DELETE /api/user-keys", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("deletes API key successfully", async () => {
    vi.mocked(createClient).mockResolvedValue(createMockSupabase() as never)

    const response = await DELETE(
      createMockRequest({ provider: "openrouter" }, "DELETE")
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.success).toBe(true)
  })

  it("returns 400 for invalid provider", async () => {
    vi.mocked(createClient).mockResolvedValue(createMockSupabase() as never)

    const response = await DELETE(
      createMockRequest({ provider: "invalid" }, "DELETE")
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.error).toBe("Invalid provider")
  })

  it("returns 401 for unauthenticated user", async () => {
    vi.mocked(createClient).mockResolvedValue(
      createMockSupabase({ userId: null }) as never
    )

    const response = await DELETE(
      createMockRequest({ provider: "openrouter" }, "DELETE")
    )
    const body = await response.json()

    expect(response.status).toBe(401)
    expect(body.error).toBe("Unauthorized")
  })

  it("returns 500 when delete fails", async () => {
    vi.mocked(createClient).mockResolvedValue(
      createMockSupabase({ deleteError: new Error("Delete failed") }) as never
    )

    const response = await DELETE(
      createMockRequest({ provider: "openrouter" }, "DELETE")
    )
    const body = await response.json()

    expect(response.status).toBe(500)
    expect(body.error).toBe("Failed to delete API key")
  })
})
