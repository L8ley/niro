import type { Chat } from "@/lib/chat-store/types"
import { fetchClient } from "@/lib/fetch"
import { createClient } from "@/lib/supabase/client"
import { subscribeToRowUpdates } from "@/lib/supabase/realtime"
import type { Tables, TablesUpdate } from "@niro/shared/database.types"

export async function fetchChats(userId: string): Promise<Chat[]> {
  const { data, error } = await createClient()
    .from("chats")
    .select("*, messages(count)")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })

  if (error) throw error
  return data.map(({ messages, ...chat }) => ({
    ...chat,
    hasMessages: messages.some(({ count }) => count > 0),
  }))
}

export async function insertChat({
  id,
  title,
  user_id,
  model,
  project_id,
}: Pick<
  Chat,
  "id" | "title" | "user_id" | "model" | "project_id"
>): Promise<Chat> {
  const { data, error } = await createClient()
    .from("chats")
    .insert({ id, title, user_id, model, project_id })
    .select()
    .single()

  if (error) throw error
  return { ...data, hasMessages: false }
}

export async function updateChat(
  chatId: string,
  fields: TablesUpdate<"chats">
): Promise<void> {
  const { error } = await createClient()
    .from("chats")
    .update(fields)
    .eq("id", chatId)

  if (error) throw error
}

/** Goes through the server because it also deletes the chat's files. */
export async function deleteChat(chatId: string): Promise<void> {
  const response = await fetchClient(`/api/chats/${chatId}`, {
    method: "DELETE",
  })
  if (!response.ok) throw new Error("Couldn't delete the chat")
}

export function subscribeToChatUpdates(
  userId: string,
  onUpdate: (chat: Tables<"chats">) => void
): () => void {
  return subscribeToRowUpdates(
    { table: "chats", filter: `user_id=eq.${userId}` },
    onUpdate
  )
}
