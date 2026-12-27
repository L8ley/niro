import { createClient } from "@/lib/supabase/client"

// Leaves a gap in `seq`; reads only order by it, and the next save rewrites
// every position from the authoritative conversation, closing the gap.
export async function deleteMessageForChat(
  chatId: string,
  messageId: string
): Promise<void> {
  const supabase = createClient()

  const { error } = await supabase
    .from("messages")
    .delete()
    .eq("chat_id", chatId)
    .eq("message_id", messageId)

  if (error) throw error
}
