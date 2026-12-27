import { subscribeToChatUpdates } from "@/lib/chat-store/chats/api"
import { subscribeToUserUpdates } from "@/lib/user-store/api"
import { afterAll, beforeAll, expect, it, vi } from "vitest"

vi.mock("@/lib/supabase/config", () => ({
  supabaseUrl: "https://project.supabase.test",
  supabaseKey: "publishable-key",
}))

const SOCKET_OPEN_DELAY_MS = 20
const base64Url = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url")

const expiresAt = Math.floor(Date.now() / 1000) + 3600
const userToken = [
  base64Url({ alg: "HS256", typ: "JWT" }),
  base64Url({ role: "authenticated", sub: "user-1", exp: expiresAt }),
  "signature",
].join(".")

const joins: { topic: string; token?: string }[] = []

class FakeWebSocket {
  readyState = 0
  onopen?: () => void

  constructor() {
    setTimeout(() => {
      this.readyState = 1
      this.onopen?.()
    }, SOCKET_OPEN_DELAY_MS)
  }

  send(frame: string) {
    const [, , topic, event, payload] = JSON.parse(frame)
    if (event === "phx_join") joins.push({ topic, token: payload.access_token })
  }

  close() {}
}

beforeAll(() => {
  vi.stubGlobal("WebSocket", FakeWebSocket)
  const session = {
    access_token: userToken,
    refresh_token: "refresh",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: expiresAt,
    user: { id: "user-1" },
  }
  document.cookie = `sb-project-auth-token=base64-${base64Url(session)}; path=/`
})

afterAll(() => vi.unstubAllGlobals())

it("listens for chat and profile changes as the signed-in user", async () => {
  subscribeToChatUpdates("user-1", () => {})
  subscribeToUserUpdates("user-1", () => {})

  await vi.waitFor(() => expect(joins).toHaveLength(2))
  expect(joins.map(({ token }) => token)).toEqual([userToken, userToken])
})

it("doesn't start listening after the page has already stopped", async () => {
  subscribeToChatUpdates("user-2", () => {})()

  subscribeToChatUpdates("user-3", () => {})
  await vi.waitFor(() =>
    expect(joins.some(({ topic }) => topic.includes("user-3"))).toBe(true)
  )
  expect(joins.some(({ topic }) => topic.includes("user-2"))).toBe(false)
})
