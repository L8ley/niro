import { GET } from "@/app/api/user-key-status/route"
import { createClient } from "@/lib/supabase/server"
import { expect, it, vi } from "vitest"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))

function mockSession({
  claims,
  result = { data: null, error: null },
}: {
  claims: { sub: string; is_anonymous?: boolean } | null
  result?: { data: unknown; error: { code: string; message: string } | null }
}) {
  const query = { eq: () => query, maybeSingle: async () => result }
  vi.mocked(createClient).mockResolvedValue({
    auth: { getClaims: async () => ({ data: claims && { claims } }) },
    from: () => ({ select: () => query }),
  } as never)
}

const getStatus = () => GET()

it.each([
  ["signed-out", null],
  ["anonymous", { sub: "user-1", is_anonymous: true }],
])("requires sign-in for %s sessions", async (_description, claims) => {
  mockSession({ claims })

  expect((await getStatus()).status).toBe(401)
})

it("reports a saved key", async () => {
  mockSession({
    claims: { sub: "user-1" },
    result: { data: { provider: "openrouter" }, error: null },
  })

  expect(await (await getStatus()).json()).toEqual({ openrouter: true })
})

it("treats a missing row as no saved key", async () => {
  mockSession({ claims: { sub: "user-1" } })

  const response = await getStatus()

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ openrouter: false })
})

it("hides database details when the lookup fails", async () => {
  mockSession({
    claims: { sub: "user-1" },
    result: { data: null, error: { code: "42P01", message: "relation x" } },
  })

  const response = await getStatus()

  expect(response.status).toBe(500)
  expect(await response.json()).toEqual({
    error: "Failed to check API key status",
  })
})
