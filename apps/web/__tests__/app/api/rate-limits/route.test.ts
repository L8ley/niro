import { GET } from "@/app/api/rate-limits/route"
import { createClient } from "@/lib/supabase/server"
import { expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))

it("hides database details when usage can't be loaded", async () => {
  const failure = { data: null, count: null, error: { message: "relation x" } }
  const query = {
    select: () => query,
    eq: () => query,
    gte: () => query,
    not: async () => failure,
    maybeSingle: async () => failure,
  }
  vi.mocked(createClient).mockResolvedValue({
    auth: { getClaims: async () => ({ data: { claims: { sub: "user-1" } } }) },
    from: () => query,
  } as never)

  const response = await GET()

  expect(response.status).toBe(500)
  expect(await response.json()).toEqual({ error: "Failed to load daily usage" })
})
