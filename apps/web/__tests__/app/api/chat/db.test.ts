import { saveChatMessages } from "@/app/api/chat/db"
import type { Database } from "@niro/shared/database.types"
import { createClient } from "@supabase/supabase-js"
import type { UIMessage } from "ai"
import { describe, expect, it, vi } from "vitest"

function createFakeSupabase(error?: string) {
  const post = vi.fn<(path: string, body: unknown) => void>()
  const client = createClient<Database>(
    "https://project.supabase.test",
    "test-key",
    {
      accessToken: async () => "test-token",
      global: {
        fetch: async (input, init) => {
          if (init?.method !== "POST")
            throw new Error("Expected a single transaction")
          post(new URL(String(input)).pathname, JSON.parse(String(init.body)))
          return error
            ? Response.json({ message: error }, { status: 409 })
            : new Response(null, { status: 204 })
        },
      },
    }
  )
  return { client, post }
}

const conversation: UIMessage[] = [
  { id: "msg-user-1", role: "user", parts: [{ type: "text", text: "hi" }] },
  {
    id: "msg-asst-1",
    role: "assistant",
    parts: [{ type: "text", text: "hello" }],
  },
]

describe("saveChatMessages", () => {
  it("persists the SDK message id and position for every message", async () => {
    const { client, post } = createFakeSupabase()

    await saveChatMessages(client, "chat-1", conversation, "gpt-5")

    expect(post).toHaveBeenCalledExactlyOnceWith(
      "/rest/v1/rpc/save_chat_messages",
      {
        p_chat_id: "chat-1",
        p_messages: [
          expect.objectContaining({ message_id: "msg-user-1", role: "user" }),
          expect.objectContaining({
            message_id: "msg-asst-1",
            role: "assistant",
          }),
        ],
      }
    )
  })

  it.each([
    [
      "code",
      "const m = new Map<string, Array<number>>()\nif (a < b && c > d) {}",
    ],
    ["HTML", '<p title="a & b">Hi</p><script>alert("hi")</script>'],
  ])("saves a message containing %s as written", async (_name, text) => {
    const { client, post } = createFakeSupabase()
    const parts: UIMessage["parts"] = [{ type: "text", text }]

    await saveChatMessages(client, "chat-1", [
      { id: "msg", role: "user", parts },
    ])

    expect(post.mock.calls[0][1]).toMatchObject({
      p_messages: [{ content: text, parts }],
    })
  })

  it("stores user file metadata and leaves absent attachments unset", async () => {
    const { client, post } = createFakeSupabase()
    const url = "https://files.example/note.txt"
    await saveChatMessages(client, "chat-1", [
      ...conversation,
      {
        id: "upload",
        role: "user",
        parts: [{ type: "file", url, mediaType: "text/plain" }],
      },
    ])

    expect(post.mock.calls[0][1]).toMatchObject({
      p_messages: [
        expect.not.objectContaining({
          experimental_attachments: expect.anything(),
        }),
        { experimental_attachments: [] },
        {
          experimental_attachments: [
            { url, contentType: "text/plain", name: "note.txt" },
          ],
        },
      ],
    })
  })

  it("never attempts to replace a chat with an empty conversation", async () => {
    const { client, post } = createFakeSupabase()
    await saveChatMessages(client, "chat-1", [])
    expect(post).not.toHaveBeenCalled()
  })

  it("reports a rejected save without exposing database details", async () => {
    const { client, post } = createFakeSupabase("payload too large")
    await expect(
      saveChatMessages(client, "chat-1", conversation)
    ).rejects.toThrow(/^Failed to save messages$/)
    expect(post).toHaveBeenCalledOnce()
  })
})

it("keeps earlier model attribution when the user switches models", async () => {
  const { client, post } = createFakeSupabase()
  await saveChatMessages(
    client,
    "chat-1",
    [
      conversation[0],
      { ...conversation[1], metadata: { model: "earlier-model" } },
      {
        id: "follow-up",
        role: "user",
        parts: [{ type: "text", text: "Explain" }],
      },
      {
        id: "answer",
        role: "assistant",
        parts: [{ type: "text", text: "Details" }],
      },
    ],
    "later-model"
  )
  expect(post.mock.calls[0][1]).toMatchObject({
    p_messages: [
      { model: null },
      { model: "earlier-model" },
      { model: null },
      { model: "later-model" },
    ],
  })
})

it("leaves both the old exchange and the later replies intact when pruning fails", async () => {
  const history = ["Old question", "Old reply", "Later question", "Later reply"]
  const client = createClient<Database>(
    "https://project.supabase.test",
    "test-key",
    {
      accessToken: async () => "test-token",
      global: {
        fetch: async (input, init) => {
          if (
            new URL(String(input)).pathname === "/rest/v1/messages" &&
            init?.method === "POST"
          ) {
            const rows: { seq: number; content: string }[] = JSON.parse(
              String(init.body)
            )
            for (const row of rows) history[row.seq] = row.content
            return new Response(null, { status: 204 })
          }
          return Response.json({ message: "Prune failed" }, { status: 409 })
        },
      },
    }
  )
  const before = [...history]
  await expect(
    saveChatMessages(client, "chat-1", conversation, "gpt-5")
  ).rejects.toThrow()
  expect(history).toEqual(before)
})

it("cancels the database request when Stop arrives during a save", async () => {
  const request = new AbortController()
  const client = createClient<Database>(
    "https://project.supabase.test",
    "test-key",
    {
      accessToken: async () => "test-token",
      global: {
        fetch: async (_, init) => {
          request.abort()
          init?.signal?.throwIfAborted()
          return new Response(null, { status: 204 })
        },
      },
    }
  )
  await expect(
    saveChatMessages(client, "chat-1", conversation, "gpt-5", request.signal)
  ).rejects.toThrow("Failed to save messages")
})
