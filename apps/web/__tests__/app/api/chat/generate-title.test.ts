import { maybeGenerateTitle } from "@/lib/chat-store/chats/generate-title"
import type { LanguageModelV3 } from "@ai-sdk/provider"
import type { Database } from "@niro/shared/database.types"
import { createClient } from "@supabase/supabase-js"
import type { UIMessage } from "ai"
import { MockLanguageModelV3 } from "ai/test"
import { afterEach, expect, it, vi } from "vitest"

const doGenerate = vi.hoisted(() => vi.fn<LanguageModelV3["doGenerate"]>())

vi.mock("@openrouter/ai-sdk-provider", () => ({
  createOpenRouter: () => ({
    chat: () => new MockLanguageModelV3({ doGenerate }),
  }),
}))

afterEach(() => {
  vi.resetAllMocks()
  vi.unstubAllEnvs()
})

const firstTurn: UIMessage[] = [
  {
    id: "first",
    role: "user",
    parts: [{ type: "text", text: "First question" }],
  },
  {
    id: "answer",
    role: "assistant",
    parts: [{ type: "text", text: "First answer" }],
  },
]

it.each([false, true])(
  "updates a first-turn title with concurrent rename %s",
  async (isRenamed) => {
    vi.stubEnv("OPENROUTER_API_KEY", "test-key")
    let title = "New Chat"
    const writes = vi.fn()
    const supabase = createClient<Database>(
      "https://project.supabase.test",
      "test-key",
      {
        accessToken: async () => "user-token",
        global: {
          fetch: async (input, init) => {
            if (init?.method === "GET") return Response.json({ title })

            const { searchParams } = new URL(String(input))
            const update = JSON.parse(String(init?.body))
            writes(searchParams.get("id"), searchParams.get("title"), update)
            if (searchParams.get("title") === `eq.${title}`)
              title = update.title
            return new Response(null, { status: 204 })
          },
        },
      }
    )
    doGenerate.mockImplementation(async () => {
      if (isRenamed) title = "My title"
      return {
        content: [{ type: "text", text: "First Conversation." }],
        finishReason: { unified: "stop", raw: undefined },
        usage: {
          inputTokens: {
            total: 1,
            noCache: 1,
            cacheRead: undefined,
            cacheWrite: undefined,
          },
          outputTokens: { total: 1, text: 1, reasoning: undefined },
        },
        warnings: [],
      }
    })

    await maybeGenerateTitle(supabase, "chat-1", firstTurn)

    expect(doGenerate.mock.calls[0]?.[0].prompt.at(-1)).toEqual({
      role: "user",
      content: [{ type: "text", text: "First question" }],
    })
    expect(writes).toHaveBeenCalledExactlyOnceWith("eq.chat-1", "eq.New Chat", {
      title: "First Conversation",
    })
    expect(title).toBe(isRenamed ? "My title" : "First Conversation")
  }
)
