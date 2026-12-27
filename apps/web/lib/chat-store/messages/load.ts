import { ChatRequestError } from "@/lib/api"
import type { Database } from "@niro/shared/database.types"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { UIMessage } from "ai"

export async function loadChatMessages(
  supabase: SupabaseClient<Database>,
  chatId: string
): Promise<UIMessage[]> {
  const { data, error } = await supabase
    .from("messages")
    .select("message_id, role, content, parts, model")
    .eq("chat_id", chatId)
    .order("seq")

  if (!data || error) {
    throw new ChatRequestError(
      503,
      "Couldn't load chat history. Please try again.",
      { cause: error, code: "CHAT_HISTORY_UNAVAILABLE" }
    )
  }

  return data.flatMap(({ message_id, role, content, parts, model }) => {
    if (role !== "user" && role !== "assistant") return []
    const textParts: UIMessage["parts"] = content
      ? [{ type: "text", text: content }]
      : []
    return {
      id: message_id,
      role,
      parts: parts ? (parts as UIMessage["parts"]) : textParts,
      metadata: model ? { model } : undefined,
    }
  })
}
