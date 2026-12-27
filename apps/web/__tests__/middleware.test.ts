// @vitest-environment node

import { config, middleware } from "@/middleware"
import { unstable_doesMiddlewareMatch as doesMiddlewareMatch } from "next/experimental/testing/server"
import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const getClaims = vi.hoisted(() => vi.fn())
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getClaims } }),
}))

beforeEach(() => {
  getClaims.mockReset().mockResolvedValue({ data: null, error: null })
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.test/")
})
afterEach(() => vi.unstubAllEnvs())

const send = (
  method: string,
  headers: Record<string, string> = {},
  path = "/api/chat"
) =>
  middleware(new NextRequest(`https://niro.chat${path}`, { method, headers }))

const host = "niro.chat"

describe("cross-site requests", () => {
  it.each(["POST", "PUT", "PATCH", "DELETE"])(
    "blocks a cross-site %s before touching the session",
    async (method) => {
      const response = await send(method, { "sec-fetch-site": "cross-site" })

      expect(response.status).toBe(403)
      expect(await response.text()).toBe("CSRF validation failed")
      expect(getClaims).not.toHaveBeenCalled()
    }
  )

  it.each([
    ["a foreign origin", { origin: "https://evil.example", host }],
    ["an opaque origin", { origin: "null", host }],
    ["another port", { origin: "https://niro.chat:8443", host }],
    ["no origin", { host }],
    ["no headers at all", {}],
    [
      "a cross-site label, even from a matching origin",
      { "sec-fetch-site": "cross-site", origin: "https://niro.chat", host },
    ],
    ["credentials but no origin", { authorization: "Bearer token", host }],
  ] as [string, Record<string, string>][])(
    "blocks a change with %s",
    async (_name, headers) => {
      expect((await send("POST", headers)).status).toBe(403)
    }
  )

  it.each([
    ["the same origin", { "sec-fetch-site": "same-origin" }],
    ["a sibling subdomain", { "sec-fetch-site": "same-site" }],
    ["the address bar", { "sec-fetch-site": "none" }],
    ["an older browser", { origin: "https://niro.chat", host }],
    [
      "behind a proxy",
      {
        origin: "https://niro.chat",
        host: "internal:3000",
        "x-forwarded-host": host,
      },
    ],
  ] as [string, Record<string, string>][])(
    "allows a change from %s",
    async (_name, headers) => {
      expect((await send("POST", headers)).status).toBe(200)
      expect(getClaims).toHaveBeenCalled()
    }
  )

  it("allows cross-site reads and only the exact Stripe webhook POST", async () => {
    const headers = { "sec-fetch-site": "cross-site" }

    expect((await send("GET", headers, "/")).status).toBe(200)
    expect((await send("POST", {}, "/api/stripe/webhook")).status).toBe(200)
    expect((await send("POST", {}, "/api/stripe/webhook/extra")).status).toBe(
      403
    )
    expect((await send("PUT", {}, "/api/stripe/webhook")).status).toBe(403)
  })
})

describe("content security policy", () => {
  const selfHosted = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'"],
    "frame-src": ["'self'"],
    "frame-ancestors": ["'none'"],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": [
      "'self'",
      "data:",
      "blob:",
      "https://project.supabase.test",
      "https://lh3.googleusercontent.com",
      "https://www.google.com",
    ],
    "connect-src": [
      "'self'",
      "wss:",
      "https://project.supabase.test",
      "wss://project.supabase.test",
    ],
  }
  const termly = "https://app.termly.io"
  const vercelToolbar = "https://vercel.live"

  it.each([
    ["on your own server", { NODE_ENV: "production" }, selfHosted],
    [
      "in development",
      { NODE_ENV: "development" },
      {
        ...selfHosted,
        "script-src": [...selfHosted["script-src"], "'unsafe-eval'"],
      },
    ],
    [
      "on Vercel",
      { NODE_ENV: "production", VERCEL: "1" },
      {
        ...selfHosted,
        "script-src": [...selfHosted["script-src"], vercelToolbar],
        "frame-src": [...selfHosted["frame-src"], vercelToolbar],
      },
    ],
    [
      "on niro.chat",
      { NODE_ENV: "production", VERCEL: "1", NIRO_OFFICIAL: "true" },
      {
        ...selfHosted,
        "script-src": [...selfHosted["script-src"], vercelToolbar, termly],
        "frame-src": [...selfHosted["frame-src"], vercelToolbar, termly],
        "connect-src": [
          ...selfHosted["connect-src"],
          termly,
          "https://us.consent.api.termly.io",
          "https://eu.consent.api.termly.io",
        ],
      },
    ],
  ])("limits what a page can load %s", async (_name, environment, expected) => {
    vi.stubEnv("VERCEL", undefined)
    vi.stubEnv("NIRO_OFFICIAL", undefined)
    for (const [name, value] of Object.entries(environment)) {
      vi.stubEnv(name, value)
    }

    const header = (await send("GET", {}, "/")).headers.get(
      "content-security-policy"
    )
    const directives = Object.fromEntries(
      (header ?? "")
        .split(";")
        .map((directive) => directive.trim().split(/\s+/))
        .filter(([name]) => name)
        .map(([name, ...sources]) => [name, sources.sort()])
    )

    expect(directives).toEqual(
      Object.fromEntries(
        Object.entries(expected).map(([name, sources]) => [
          name,
          [...sources].sort(),
        ])
      )
    )
  })
})

it("allows live updates from a local database", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321")

  const header = (await send("GET", {}, "/")).headers.get(
    "content-security-policy"
  )

  expect(header).toMatch(/connect-src [^;]*ws:\/\/127\.0\.0\.1:54321/)
})

it.each([
  ["/", true],
  ["/c/chat-1", true],
  ["/auth/callback", true],
  ["/api/chat", true],
  ["/api/user-keys", true],
  ["/_next/static/chunks/main.js", false],
  ["/_next/image", false],
  ["/favicon.ico", false],
  ["/banner_valley.jpg", false],
])("decides whether to guard %s", (url, isGuarded) => {
  expect(doesMiddlewareMatch({ config, nextConfig: {}, url })).toBe(isGuarded)
})
