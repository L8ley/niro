import { NEW_CHAT_TITLE } from "@/lib/config"
import { getTextFromParts } from "@/lib/message-utils"
import type { Database } from "@niro/shared/database.types"
import { TITLE_MODEL } from "@niro/shared/models/config"
import { createOpenRouter } from "@openrouter/ai-sdk-provider"
import type { SupabaseClient } from "@supabase/supabase-js"
import { generateText, type UIMessage } from "ai"

const MAX_TITLE_LENGTH = 60
const MAX_PROMPT_LENGTH = 2000

const TITLE_SYSTEM_PROMPT =
  "You write concise 3–6 word titles for chat conversations. " +
  "Return only the title text — no quotes, no punctuation at the end, no prefix like 'Title:'."

export async function maybeGenerateTitle(
  supabase: SupabaseClient<Database>,
  chatId: string,
  messages: UIMessage[]
): Promise<void> {
  if (messages.filter(({ role }) => role === "assistant").length !== 1) return

  const { data: chat, error } = await supabase
    .from("chats")
    .select("title")
    .eq("id", chatId)
    .single()

  if (error) throw error
  if (chat.title !== NEW_CHAT_TITLE) return

  const firstUser = messages.find(({ role }) => role === "user")
  if (!firstUser) return

  await generateChatTitle(supabase, chatId, getTextFromParts(firstUser.parts))
}

async function generateChatTitle(
  supabase: SupabaseClient<Database>,
  chatId: string,
  firstUserMessage: string
): Promise<void> {
  const trimmed = firstUserMessage.trim()
  if (!trimmed) return
  if (!process.env.OPENROUTER_API_KEY) return

  const truncated =
    trimmed.length > MAX_PROMPT_LENGTH
      ? trimmed.slice(0, MAX_PROMPT_LENGTH)
      : trimmed

  try {
    const openrouter = createOpenRouter({
      apiKey: process.env.OPENROUTER_API_KEY,
    })

    const { text } = await generateText({
      model: openrouter.chat(TITLE_MODEL.slice("openrouter:".length)),
      system: TITLE_SYSTEM_PROMPT,
      prompt: truncated,
    })

    const title = sanitizeTitle(text) || fallbackTitle(truncated)

    const { error } = await supabase
      .from("chats")
      .update({ title })
      .eq("id", chatId)
      .eq("title", NEW_CHAT_TITLE)

    if (error) {
      console.error("Failed to update chat title:", error)
    }
  } catch (err) {
    console.error("Title generation failed:", err)
  }
}

function sanitizeTitle(raw: string): string {
  return raw
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/[.!?]+$/g, "")
    .slice(0, MAX_TITLE_LENGTH)
    .trim()
}

function fallbackTitle(prompt: string): string {
  return prompt.slice(0, MAX_TITLE_LENGTH).trim() || NEW_CHAT_TITLE
}
