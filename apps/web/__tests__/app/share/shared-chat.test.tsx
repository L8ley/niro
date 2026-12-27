import { existsSync } from "node:fs"
import ShareChat, { generateMetadata } from "@/app/share/[chatId]/page"
import { APP_DOMAIN } from "@/lib/config"
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/supabase/config", () => ({
  supabaseUrl: "https://project.supabase.test",
  supabaseKey: "test-browser-key",
}))

const reply = (id: number, seq: number, parts: object[]) => ({
  id,
  seq,
  role: "assistant",
  content: null,
  parts,
})
const chats = [
  {
    id: "trip-chat",
    title: "Trip ideas",
    public: true,
    created_at: "2026-12-01T12:00:00Z",
    messages: [
      reply(1, 4, [
        { type: "text", text: "Madeira stays warm" },
        {
          type: "tool-generateImage",
          toolCallId: "image",
          state: "output-available",
          input: { prompt: "A beach" },
          output: { url: "https://files.example.org/beach.png" },
        },
      ]),
      reply(2, 2, [
        {
          type: "source-url",
          sourceId: "guide",
          url: "https://example.org/lisbon",
          title: "Lisbon guide",
        },
        { type: "text", text: "Try Lisbon" },
      ]),
      { id: 3, seq: 3, role: "user", content: "And in winter?", parts: null },
      {
        id: 4,
        seq: 1,
        role: "user",
        content: null,
        parts: [{ type: "text", text: "Where should I go?" }],
      },
    ],
  },
  {
    id: "private-chat",
    title: "Salary notes",
    public: false,
    created_at: "2026-12-01T12:00:00Z",
    messages: [],
  },
  {
    id: "untitled-chat",
    title: null,
    public: true,
    created_at: "2026-12-01T12:00:00Z",
    messages: [],
  },
]

beforeEach(() => {
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-service-key")
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const { searchParams } = new URL(String(input))
    const chat = chats.find(
      (row) =>
        searchParams.get("id") === `eq.${row.id}` &&
        [null, `eq.${row.public}`].includes(searchParams.get("public"))
    )
    if (!chat) {
      return Response.json(
        { code: "PGRST116", message: "No rows" },
        { status: 406 }
      )
    }
    const isOrdered = searchParams.get("messages.order") === "seq.asc"
    return Response.json({
      ...chat,
      messages: isOrdered
        ? chat.messages.toSorted((a, b) => a.seq - b.seq)
        : chat.messages,
    })
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const pageProps = (chatId: string) => ({ params: Promise.resolve({ chatId }) })

it("shows both sides of the chat in the order it was sent", async () => {
  const { container } = render(await ShareChat(pageProps("trip-chat")))
  await screen.findByText("Madeira stays warm")
  const text = container.textContent ?? ""
  const positions = [
    "Where should I go?",
    "Try Lisbon",
    "And in winter?",
    "Madeira stays warm",
  ].map((message) => text.indexOf(message))

  expect(positions).not.toContain(-1)
  expect(positions).toEqual(positions.toSorted((a, b) => a - b))
})

it("dates the chat, links to Niro and offers nothing to type in", async () => {
  render(await ShareChat(pageProps("trip-chat")))
  expect(screen.getByText("December 1, 2026").getAttribute("datetime")).toBe(
    "2026-12-01"
  )
  for (const name of ["Niro", /^Ask Niro/]) {
    expect(screen.getByRole("link", { name }).getAttribute("href")).toBe("/")
  }
  expect(screen.queryByRole("textbox")).toBeNull()
})

it("makes Ask Niro one stop for keyboard users", async () => {
  render(await ShareChat(pageProps("trip-chat")))
  const link = screen.getByRole("link", { name: /^Ask Niro/ })
  expect(link.querySelector("a, button, [tabindex]")).toBeNull()
  expect(link.parentElement?.closest("a, button")).toBeNull()
})

it("gives an untitled chat a heading", async () => {
  render(await ShareChat(pageProps("untitled-chat")))
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Chat")
})

it("lists web pages as sources but not generated images", async () => {
  render(await ShareChat(pageProps("trip-chat")))
  expect(screen.getAllByRole("button", { name: /^Sources/ })).toHaveLength(1)
})

it("describes a shared chat in its link preview", async () => {
  expect(await generateMetadata(pageProps("trip-chat"))).toMatchObject({
    title: "Trip ideas",
    openGraph: {
      title: "Trip ideas",
      type: "article",
      url: `${APP_DOMAIN}/share/trip-chat`,
    },
    twitter: { title: "Trip ideas" },
  })
})

it("keeps the site's preview image", async () => {
  const { openGraph } = await generateMetadata(pageProps("trip-chat"))
  expect(openGraph?.images).toBe(`${APP_DOMAIN}/opengraph-image.jpg`)
  expect(existsSync("app/opengraph-image.jpg")).toBe(true)
})

it("keeps a private chat's title out of its link preview", async () => {
  const metadata = await generateMetadata(pageProps("private-chat"))
  expect(metadata.title).toBe("Chat")
  expect(JSON.stringify(metadata)).not.toContain("Salary notes")
})
