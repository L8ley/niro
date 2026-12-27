import { respondWithRows } from "@/__tests__/fake-postgrest"
import { defaultPreferences } from "@/lib/user-preference-store/utils"
import { getUserProfile } from "@/lib/user/api"
import type { Database } from "@niro/shared/database.types"
import { createClient, type User } from "@supabase/supabase-js"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const session = vi.hoisted(() => ({
  user: null as User | null,
  rows: [] as object[],
  requests: [] as URL[],
}))

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    const client = createClient<Database>(
      "https://project.supabase.test",
      "test-key",
      {
        auth: { persistSession: false },
        global: {
          fetch: async (input, init) => {
            session.requests.push(new URL(String(input)))
            return respondWithRows(init, session.rows)
          },
        },
      }
    )
    vi.spyOn(client.auth, "getUser").mockImplementation(async () =>
      session.user
        ? { data: { user: session.user }, error: null }
        : ({ data: { user: null }, error: new Error("No session") } as never)
    )
    return client
  },
}))

const account: User = {
  id: "user-1",
  aud: "authenticated",
  created_at: "2026-01-01T00:00:00Z",
  app_metadata: {},
  user_metadata: { name: "Ada", avatar_url: "https://example.org/ada.png" },
}
const row = {
  id: "user-1",
  email: "ada@example.com",
  display_name: null,
  profile_image: null,
  premium: true,
  favorite_models: ["first"],
  user_preferences: null,
}

beforeEach(() => {
  session.user = account
  session.rows = [row]
  session.requests = []
})
afterEach(() => vi.restoreAllMocks())

it("has no profile for a signed-out visitor", async () => {
  session.user = null

  await expect(getUserProfile()).resolves.toBeNull()
  expect(session.requests).toEqual([])
})

it("combines the account row with the Google name and photo", async () => {
  await expect(getUserProfile()).resolves.toMatchObject({
    id: "user-1",
    email: "ada@example.com",
    premium: true,
    favorite_models: ["first"],
    display_name: "Ada",
    profile_image: "https://example.org/ada.png",
    preferences: undefined,
  })
  expect(session.requests[0]?.searchParams.get("id")).toBe("eq.user-1")
})

it("uses an empty name and photo when Google has none", async () => {
  session.user = { ...account, user_metadata: {} }

  await expect(getUserProfile()).resolves.toMatchObject({
    display_name: "",
    profile_image: "",
  })
})

it("includes saved preferences", async () => {
  session.rows = [
    { ...row, user_preferences: { layout: "sidebar", memory_enabled: true } },
  ]

  const profile = await getUserProfile()

  expect(profile?.preferences).toEqual({
    ...defaultPreferences,
    layout: "sidebar",
    memoryEnabled: true,
  })
})
