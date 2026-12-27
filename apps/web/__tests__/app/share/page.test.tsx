import Article from "@/app/share/[chatId]/article"
import ShareChat from "@/app/share/[chatId]/page"
import { cleanup, render, screen } from "@testing-library/react"
import { isValidElement, type ReactNode } from "react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/supabase/config", () => ({
  supabaseUrl: "https://project.supabase.test",
  supabaseKey: "test-browser-key",
}))

const serviceKey = "test-service-key"
const chats = [
  { id: "shared-chat", title: "Trip ideas", public: true },
  { id: "private-chat", title: "Salary notes", public: false },
]
const messages = [
  {
    id: 1,
    role: "assistant",
    content: "Try Lisbon",
    parts: [
      { type: "reasoning", text: "The user sounds stressed" },
      {
        type: "tool-webSearch",
        toolCallId: "search",
        state: "output-available",
        input: { query: "Private search terms" },
        output: [
          {
            url: "https://example.org/lisbon",
            title: "Lisbon guide",
            text: "Full page text",
          },
        ],
      },
      { type: "text", text: "Try Lisbon" },
    ],
  },
]

beforeEach(() => {
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", serviceKey)
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const { searchParams } = new URL(String(input))
      const canReadOthersChats =
        new Headers(init?.headers).get("apikey") === serviceKey
      const chat = chats.find(
        (row) =>
          canReadOthersChats &&
          searchParams.get("id") === `eq.${row.id}` &&
          [null, `eq.${row.public}`].includes(searchParams.get("public"))
      )
      return chat
        ? Response.json({
            ...chat,
            created_at: "2026-12-01T00:00:00Z",
            messages,
          })
        : Response.json(
            { code: "PGRST116", message: "No rows" },
            { status: 406 }
          )
    }
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

async function openSharedChat(chatId: string) {
  render(await ShareChat({ params: Promise.resolve({ chatId }) }))
}

it("shows a shared chat's replies without its reasoning", async () => {
  await openSharedChat("shared-chat")
  expect(screen.getByRole("heading", { name: "Trip ideas" })).toBeTruthy()
  expect(await screen.findByText("Try Lisbon")).toBeTruthy()
  expect(screen.queryByText(/sounds stressed/)).toBeNull()
})

// Next.js sends every prop of a client component to the visitor.
function collectSourceProps(node: ReactNode): unknown[] {
  if (Array.isArray(node)) return node.flatMap(collectSourceProps)
  if (!isValidElement<{ children?: ReactNode; sources?: unknown }>(node))
    return []
  const { children, sources } = node.props
  return [...(sources ? [sources] : []), ...collectSourceProps(children)]
}

it("sends visitors only the address and title of each source", async () => {
  const page = await ShareChat({
    params: Promise.resolve({ chatId: "shared-chat" }),
  })
  expect(
    collectSourceProps(Article(page.props as Parameters<typeof Article>[0]))
  ).toEqual([[{ url: "https://example.org/lisbon", title: "Lisbon guide" }]])
})

it("keeps a private chat unavailable", async () => {
  await openSharedChat("private-chat")
  expect(
    screen.getByRole("heading", { name: "This chat is unavailable" })
  ).toBeTruthy()
  expect(screen.queryByText("Salary notes")).toBeNull()
  expect(screen.queryByText("Try Lisbon")).toBeNull()
})
