import { respondWithRows } from "@/__tests__/fake-postgrest"
import { deleteMessageForChat } from "@/lib/chat-store/messages/api"
import { loadChatMessages } from "@/lib/chat-store/messages/load"
import type { Database } from "@niro/shared/database.types"
import { createClient } from "@supabase/supabase-js"
import { afterEach, expect, it, vi } from "vitest"

const backend = vi.hoisted(() => ({ fetch: vi.fn<typeof fetch>() }))

function connect() {
  return createClient<Database>("https://project.supabase.test", "test-key", {
    accessToken: async () => "user-token",
    global: { fetch: (input, init) => backend.fetch(input, init) },
  })
}
vi.mock("@/lib/supabase/client", () => ({ createClient: () => connect() }))

afterEach(() => vi.resetAllMocks())

function messageRow(id: string, role: string, fields: object = {}) {
  return {
    message_id: id,
    role,
    content: null,
    parts: null,
    created_at: "2026-01-01T00:00:00Z",
    experimental_attachments: null,
    message_group_id: null,
    model: null,
    ...fields,
  }
}

it("loads a chat's conversation in order, using plain text for older messages", async () => {
  const parts = [
    { type: "text", text: "Answer" },
    { type: "source-url", sourceId: "1", url: "https://example.org" },
  ]
  backend.fetch.mockImplementation(async (_input, init) =>
    respondWithRows(init, [
      messageRow("instructions", "system", { content: "Be brief" }),
      messageRow("question", "user", { content: "Question" }),
      messageRow("answer", "assistant", { parts, model: "model-1" }),
      messageRow("empty", "assistant"),
    ])
  )

  const messages = await loadChatMessages(connect(), "chat-1")

  expect(messages).toMatchObject([
    {
      id: "question",
      role: "user",
      parts: [{ type: "text", text: "Question" }],
    },
    {
      id: "answer",
      role: "assistant",
      parts,
      metadata: { model: "model-1" },
    },
    { id: "empty", role: "assistant", parts: [] },
  ])
  expect(messages[0].metadata).toBeUndefined()
  const { searchParams } = new URL(String(backend.fetch.mock.calls[0]?.[0]))
  expect(searchParams.get("chat_id")).toBe("eq.chat-1")
  expect(searchParams.get("order")).toBe("seq.asc")
})

it("reports history that can't be loaded instead of showing an empty chat", async () => {
  backend.fetch.mockResolvedValue(
    Response.json({ message: "Offline" }, { status: 500 })
  )

  await expect(loadChatMessages(connect(), "chat-1")).rejects.toMatchObject({
    message: "Couldn't load chat history. Please try again.",
    statusCode: 503,
    code: "CHAT_HISTORY_UNAVAILABLE",
  })
})

it("deletes one message from one chat and reports a failure", async () => {
  backend.fetch.mockResolvedValueOnce(new Response(null, { status: 204 }))

  await deleteMessageForChat("chat-1", "message-1")

  const [input, init] = backend.fetch.mock.calls[0] ?? []
  const { pathname, searchParams } = new URL(String(input))
  expect(init?.method).toBe("DELETE")
  expect(pathname).toBe("/rest/v1/messages")
  expect(searchParams.get("chat_id")).toBe("eq.chat-1")
  expect(searchParams.get("message_id")).toBe("eq.message-1")

  backend.fetch.mockResolvedValue(
    Response.json({ message: "Offline" }, { status: 500 })
  )
  await expect(deleteMessageForChat("chat-1", "message-1")).rejects.toBeTruthy()
})
