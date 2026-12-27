// @vitest-environment node

import { GET as getKeyStatus } from "@/app/api/user-key-status/route"
import { DELETE as deleteKey, POST as saveKey } from "@/app/api/user-keys/route"
import { authenticateRequest } from "@/lib/auth/authenticate-request"
import { getUserKey } from "@/lib/user-keys"
import type { Database } from "@niro/shared/database.types"
import { createClient } from "@supabase/supabase-js"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.hoisted(() =>
  vi.stubEnv("ENCRYPTION_KEY", "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=")
)
vi.mock("@/lib/auth/authenticate-request", () => ({
  authenticateRequest: vi.fn(),
}))

type KeyRow = Pick<
  Database["public"]["Tables"]["user_keys"]["Row"],
  "user_id" | "provider" | "encrypted_key" | "iv"
>

const savedByEarlierRelease: KeyRow = {
  user_id: "user-1",
  provider: "openrouter",
  encrypted_key:
    "cc3612549ca5b1f51a6d0611369ed12a1f337ddd9bca4a7993202ba7e15603f6:5f0dc0e7298a2c7b8d28d85b54f0f574",
  iv: "cc760262a15e9a14e4ed9bad94138df6",
}
const otherUsersKey: KeyRow = { ...savedByEarlierRelease, user_id: "user-2" }

const database = { rows: [] as KeyRow[], isDown: false }

// Stands in for the user_keys table, one row per user and provider. It has no
// row level security, so a query that isn't limited to the user shows up here.
async function respond(input: RequestInfo | URL, init?: RequestInit) {
  const { pathname, searchParams } = new URL(String(input))
  if (pathname !== "/rest/v1/user_keys") {
    throw new Error(`Unexpected request: ${pathname}`)
  }
  if (database.isDown) {
    return Response.json({ message: "relation x" }, { status: 400 })
  }

  if (init?.method === "POST") {
    const saved: KeyRow = JSON.parse(String(init.body))
    database.rows = [
      ...database.rows.filter(
        (row) =>
          row.user_id !== saved.user_id || row.provider !== saved.provider
      ),
      saved,
    ]
    return new Response(null, { status: 201 })
  }

  const isMatch = (row: KeyRow) =>
    (["user_id", "provider"] as const).every((column) => {
      const filter = searchParams.get(column)
      return filter === null || filter === `eq.${row[column]}`
    })
  const matches = database.rows.filter(isMatch)
  if (init?.method === "DELETE") {
    database.rows = database.rows.filter((row) => !isMatch(row))
    return new Response(null, { status: 204 })
  }
  const wantsOneRow = new Headers(init?.headers)
    .get("accept")
    ?.includes("vnd.pgrst.object")
  if (!wantsOneRow) return Response.json(matches)
  return matches.length === 1
    ? Response.json(matches[0])
    : Response.json({ code: "PGRST116", message: "No rows" }, { status: 406 })
}

const supabase = createClient<Database>(
  "https://project.supabase.test",
  "test-key",
  { accessToken: async () => "user-token", global: { fetch: respond } }
)

const send = (method: string, body: unknown) =>
  new Request("https://niro.test/api/user-keys", {
    method,
    body: JSON.stringify(body),
  })
const readStatus = async () => (await getKeyStatus()).json()

beforeEach(() => {
  database.rows = [otherUsersKey]
  database.isDown = false
  vi.mocked(authenticateRequest).mockResolvedValue({
    userId: "user-1",
    supabase,
  })
})

afterEach(() => vi.restoreAllMocks())

it("saves, replaces and deletes a key without exposing it or touching anyone else's", async () => {
  expect(await readStatus()).toEqual({ openrouter: false })

  for (const apiKey of ["sk-or-v1-first", "sk-or-v1-second"]) {
    const response = await saveKey(
      send("POST", { provider: "openrouter", apiKey })
    )
    expect(response.status).toBe(200)
    expect(await response.text()).not.toContain(apiKey)
    expect(JSON.stringify(database.rows)).not.toContain(apiKey)
    expect(database.rows).toHaveLength(2)
    expect(await getUserKey(supabase, "user-1", "openrouter")).toBe(apiKey)
    expect(await readStatus()).toEqual({ openrouter: true })
  }

  const deleted = await deleteKey(send("DELETE", { provider: "openrouter" }))
  expect(deleted.status).toBe(200)
  expect(await readStatus()).toEqual({ openrouter: false })
  expect(await getUserKey(supabase, "user-1", "openrouter")).toBeNull()
  expect(database.rows).toEqual([otherUsersKey])
})

it("reads a key saved by an earlier release", async () => {
  database.rows = [savedByEarlierRelease]

  expect(await getUserKey(supabase, "user-1", "openrouter")).toBe(
    "sk-or-v1-niro-stored-key-example"
  )
})

it("ignores a saved key that can't be decrypted", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {})
  database.rows = [{ ...savedByEarlierRelease, iv: "00".repeat(16) }]

  expect(await getUserKey(supabase, "user-1", "openrouter")).toBeNull()
})

it("hides database details when a key can't be saved or deleted", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {})
  database.isDown = true

  for (const response of [
    await saveKey(send("POST", { provider: "openrouter", apiKey: "sk-key" })),
    await deleteKey(send("DELETE", { provider: "openrouter" })),
  ]) {
    expect(response.status).toBe(500)
    expect(await response.text()).not.toContain("relation x")
  }
})
