import { authenticateRequest } from "@/lib/auth/authenticate-request"
import { createClient } from "@/lib/supabase/server"
import { expect, it, vi } from "vitest"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))

function mockSession(claims: { sub: string; is_anonymous?: boolean } | null) {
  const supabase = {
    auth: {
      getClaims: vi.fn().mockResolvedValue({
        data: claims ? { claims } : null,
        error: null,
      }),
    },
  }
  vi.mocked(createClient).mockResolvedValue(supabase as never)
  return supabase
}

it("uses the cookie session", async () => {
  const supabase = mockSession({ sub: "cookie-user" })

  expect(await authenticateRequest()).toEqual({
    userId: "cookie-user",
    supabase,
  })
})

it.each([
  ["no session", null],
  ["an anonymous session", { sub: "guest-user", is_anonymous: true }],
])("rejects %s", async (_name, claims) => {
  mockSession(claims)

  expect(await authenticateRequest()).toEqual({ userId: null, supabase: null })
})
