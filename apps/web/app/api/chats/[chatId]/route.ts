import { deleteChatFiles } from "@/lib/attachment-storage"
import { authenticateRequest } from "@/lib/auth/authenticate-request"
import { z } from "zod"

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ chatId: string }> }
): Promise<Response> {
  const { userId, supabase } = await authenticateRequest()
  if (!userId || !supabase) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }

  const chatId = z.guid().safeParse((await params).chatId)
  if (!chatId.success) {
    return Response.json({ error: "Invalid chat ID" }, { status: 400 })
  }

  try {
    await deleteChatFiles(supabase, { "chats.id": chatId.data })
    const { error } = await supabase
      .from("chats")
      .delete()
      .eq("id", chatId.data)
      .eq("user_id", userId)
    if (error) throw error
  } catch (error) {
    console.error("Failed to delete chat:", error)
    return Response.json({ error: "Failed to delete chat" }, { status: 500 })
  }

  return new Response(null, { status: 204 })
}
