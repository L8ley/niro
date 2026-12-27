import {
  getFileAttachments,
  getReplyModel,
  getTextFromParts,
} from "@/lib/message-utils"
import type { Database, Json } from "@niro/shared/database.types"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { UIMessage } from "ai"

export async function saveChatMessages(
  supabase: SupabaseClient<Database>,
  chatId: string,
  messages: UIMessage[],
  model?: string,
  signal?: AbortSignal
): Promise<void> {
  if (messages.length === 0) return

  const payload = messages.map((msg, seq) => {
    const files = getFileAttachments(msg)
    const attachments = files.length ? files : undefined

    return {
      message_id: msg.id,
      role: msg.role,
      content: getTextFromParts(msg.parts),
      parts: msg.parts,
      experimental_attachments: msg.role === "user" ? attachments : [],
      model:
        msg.role !== "assistant"
          ? null
          : seq === messages.length - 1
            ? model
            : (getReplyModel(msg) ?? null),
    }
  })

  // The SDK leaves optional tool fields undefined. Persist only their JSON representation.
  const rows: Json = JSON.parse(JSON.stringify(payload))
  const save = supabase.rpc("save_chat_messages", {
    p_chat_id: chatId,
    p_messages: rows,
  })
  if (signal) save.abortSignal(signal)
  const { error } = await save
  if (error) throw new Error("Failed to save messages", { cause: error })
}
