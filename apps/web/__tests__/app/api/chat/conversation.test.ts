import { resolveConversation } from "@/app/api/chat/conversation"
import { tool, type UIMessage } from "ai"
import { describe, expect, it } from "vitest"
import { z } from "zod"

function textMessage(
  id: string,
  role: "user" | "assistant",
  text: string
): UIMessage {
  return { id, role, parts: [{ type: "text", text }] }
}

const history: UIMessage[] = [
  textMessage("m1", "user", "first question"),
  textMessage("m2", "assistant", "first answer"),
  textMessage("m3", "user", "second question"),
  textMessage("m4", "assistant", "second answer"),
]

const searchTool = tool({
  description: "search",
  inputSchema: z.object({ query: z.string() }),
})

const ids = (messages: UIMessage[]) => messages.map((m) => m.id)

describe("resolveConversation", () => {
  it("appends the incoming message to the stored history", async () => {
    const result = await resolveConversation({
      history,
      tools: {},
      message: textMessage("m5", "user", "third question"),
      trigger: "submit-message",
    })

    expect(ids(result)).toEqual(["m1", "m2", "m3", "m4", "m5"])
  })

  it("replaces an edited message and drops subsequent turns", async () => {
    const result = await resolveConversation({
      history,
      tools: {},
      message: textMessage("m3", "user", "edited question"),
      trigger: "submit-message",
    })

    expect(result).toEqual([
      ...history.slice(0, 2),
      textMessage("m3", "user", "edited question"),
    ])
  })

  it("drops the target assistant message when regenerating it", async () => {
    const result = await resolveConversation({
      history,
      tools: {},
      message: textMessage("m3", "user", "second question"),
      trigger: "regenerate-message",
      messageId: "m4",
    })

    expect(ids(result)).toEqual(["m1", "m2", "m3"])
  })

  it("keeps the target user message when regenerating from it", async () => {
    const result = await resolveConversation({
      history,
      tools: {},
      message: textMessage("m3", "user", "second question"),
      trigger: "regenerate-message",
      messageId: "m3",
    })

    expect(ids(result)).toEqual(["m1", "m2", "m3"])
  })

  it("regenerates the trailing message when no messageId is given", async () => {
    const result = await resolveConversation({
      history,
      tools: {},
      trigger: "regenerate-message",
    })

    expect(ids(result)).toEqual(["m1", "m2", "m3"])
  })

  it("falls back to structural validation when a tool input no longer matches", async () => {
    const history: UIMessage[] = [
      textMessage("m1", "user", "search please"),
      {
        id: "m2",
        role: "assistant",
        parts: [
          {
            type: "tool-search",
            toolCallId: "call-1",
            state: "input-available",
            input: { wrongField: 123 },
          },
        ],
      },
    ]

    const result = await resolveConversation({
      history,
      tools: { search: searchTool },
      message: textMessage("m3", "user", "next"),
      trigger: "submit-message",
    })

    expect(ids(result)).toEqual(["m1", "m2", "m3"])
  })

  it("rejects a structurally invalid message", async () => {
    await expect(
      resolveConversation({
        history: [],
        tools: {},
        message: { id: "bad", role: "user", parts: [] },
        trigger: "submit-message",
      })
    ).rejects.toMatchObject({ statusCode: 400, code: "INVALID_MESSAGES" })
  })
})
