import { deleteChatFiles } from "@/lib/attachment-storage"
import { authenticateRequest } from "@/lib/auth/authenticate-request"
import { z } from "zod"

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ projectId: string }> }
): Promise<Response> {
  const { userId, supabase } = await authenticateRequest()
  if (!userId || !supabase) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }

  const projectId = z.guid().safeParse((await params).projectId)
  if (!projectId.success) {
    return Response.json({ error: "Invalid project ID" }, { status: 400 })
  }

  try {
    await deleteChatFiles(supabase, { "chats.project_id": projectId.data })
    const { error } = await supabase
      .from("projects")
      .delete()
      .eq("id", projectId.data)
      .eq("user_id", userId)
    if (error) throw error
  } catch (error) {
    console.error("Failed to delete project:", error)
    return Response.json({ error: "Failed to delete project" }, { status: 500 })
  }

  return new Response(null, { status: 204 })
}
