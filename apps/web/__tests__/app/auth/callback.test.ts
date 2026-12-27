// @vitest-environment node

import { GET } from "@/app/auth/callback/route"
import { DEFAULT_FAVORITE_MODELS } from "@/lib/config"
import { createClient } from "@/lib/supabase/server"
import type { Database, Tables } from "@niro/shared/database.types"
import { createClient as createSupabase } from "@supabase/supabase-js"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))

const supabaseUrl = "https://project.supabase.test"
const profiles = new Map<string, Partial<Tables<"users">>>()

async function respond(input: RequestInfo | URL, init?: RequestInit) {
  const { pathname } = new URL(String(input))
  if (pathname !== "/rest/v1/users" || init?.method !== "POST") {
    throw new Error(`Unexpected request: ${pathname}`)
  }
  const profile = JSON.parse(String(init.body))
  if (profiles.has(profile.id)) {
    const ignoresDuplicates = new Headers(init.headers)
      .get("prefer")
      ?.includes("ignore-duplicates")
    return ignoresDuplicates
      ? new Response(null, { status: 201 })
      : Response.json({ code: "23505", message: "Duplicate" }, { status: 409 })
  }
  profiles.set(profile.id, profile)
  return new Response(null, { status: 201 })
}

function mockGoogle({
  email = "ada@example.com",
  error = null,
}: { email?: string | null; error?: Error | null } = {}) {
  const supabase = createSupabase<Database>(supabaseUrl, "test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: respond },
  })
  const exchange = vi
    .spyOn(supabase.auth, "exchangeCodeForSession")
    .mockResolvedValue({
      data: error
        ? { user: null, session: null }
        : { user: { id: "user-1", email }, session: {} },
      error,
    } as never)
  vi.mocked(createClient).mockResolvedValue(supabase as never)
  return exchange
}

async function returnFromGoogle(query: string, host = "niro.chat") {
  const protocol = host.startsWith("localhost") ? "http" : "https"
  const response = await GET(
    new Request(`${protocol}://${host}/auth/callback?${query}`, {
      headers: { host },
    })
  )
  expect(response.status).toBe(307)
  return new URL(response.headers.get("location") ?? "")
}

beforeEach(() => profiles.clear())
afterEach(() => vi.restoreAllMocks())

it("creates a free profile on the first sign-in and opens the home page", async () => {
  const exchange = mockGoogle()

  const destination = await returnFromGoogle("code=one-time-code")

  expect(exchange).toHaveBeenCalledWith("one-time-code")
  expect(destination.href).toBe("https://niro.chat/?signedIn=1")
  expect(profiles.get("user-1")).toMatchObject({
    id: "user-1",
    email: "ada@example.com",
    premium: false,
    favorite_models: DEFAULT_FAVORITE_MODELS,
  })
})

it("leaves a returning person's profile alone", async () => {
  const existing = { id: "user-1", premium: true, favorite_models: ["mine"] }
  profiles.set("user-1", existing)
  mockGoogle()

  const destination = await returnFromGoogle("code=one-time-code")

  expect(destination.href).toBe("https://niro.chat/?signedIn=1")
  expect(profiles.get("user-1")).toEqual(existing)
})

it("returns to the requested page on this site", async () => {
  mockGoogle()

  const destination = await returnFromGoogle(
    `code=one-time-code&next=${encodeURIComponent("/c/chat-1?tab=files")}`
  )

  expect(destination.href).toBe("https://niro.chat/c/chat-1?tab=files")
})

it.each([
  "@evil.example",
  ".evil.example",
  "//evil.example",
  "/\\evil.example",
  "/\t/evil.example",
  "/\t/[",
  "https://evil.example",
  "//niro.chat/c/chat-1",
])("opens the home page instead of %j", async (next) => {
  mockGoogle()

  const destination = await returnFromGoogle(
    `code=one-time-code&next=${encodeURIComponent(next)}`
  )

  expect(destination.href).toBe("https://niro.chat/?signedIn=1")
})

it("stays on plain HTTP during local development", async () => {
  mockGoogle()

  const destination = await returnFromGoogle("code=code", "localhost:3000")

  expect(destination.href).toBe("http://localhost:3000/?signedIn=1")
})

it("explains a callback without a code instead of signing in", async () => {
  const exchange = mockGoogle()

  const destination = await returnFromGoogle("error=access_denied")

  expect(destination.pathname).toBe("/auth/error")
  expect(destination.searchParams.get("code")).toBe("missing_code")
  expect(exchange).not.toHaveBeenCalled()
})

it.each([
  [
    "the code is rejected",
    { error: new Error("Code expired") },
    "sign_in_failed",
  ],
  ["the account has no email", { email: null }, "missing_account"],
])("explains the failure when %s", async (_name, result, code) => {
  vi.spyOn(console, "error").mockImplementation(() => {})
  mockGoogle(result)

  const destination = await returnFromGoogle("code=code&next=/c/chat-1")

  expect(destination.origin + destination.pathname).toBe(
    "https://niro.chat/auth/error"
  )
  expect(destination.searchParams.get("code")).toBe(code)
  expect(destination.searchParams.has("message")).toBe(false)
  expect(profiles.size).toBe(0)
})
