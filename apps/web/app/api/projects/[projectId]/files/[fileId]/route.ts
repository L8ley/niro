import { authenticateRequest } from "@/lib/auth/authenticate-request"
import { decodeProjectFileBytes } from "@/lib/projects/file-bytes"
import { z } from "zod"

const fileParams = z.object({ projectId: z.guid(), fileId: z.guid() })

type RouteContext = { params: Promise<z.infer<typeof fileParams>> }

export async function GET(
  _req: Request,
  { params }: RouteContext
): Promise<Response> {
  const { supabase } = await authenticateRequest()
  if (!supabase) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }

  const parsed = fileParams.safeParse(await params)
  if (!parsed.success) {
    return Response.json(
      { error: "Invalid project or file ID" },
      { status: 400 }
    )
  }
  const { projectId, fileId } = parsed.data

  const { data: file, error } = await supabase
    .from("project_files")
    .select("name,media_type,content")
    .eq("project_id", projectId)
    .eq("id", fileId)
    .maybeSingle()
  if (error) {
    return Response.json(
      { error: "Failed to load project file" },
      { status: 500 }
    )
  }
  if (!file) {
    return Response.json({ error: "Project file not found" }, { status: 404 })
  }

  const bytes = decodeProjectFileBytes(file.content)
  const encodedName = encodeURIComponent(file.name).replace(
    /[!'()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`
  )
  return new Response(bytes, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": file.media_type,
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodedName}`,
      "X-Content-Type-Options": "nosniff",
    },
  })
}

export async function DELETE(
  _req: Request,
  { params }: RouteContext
): Promise<Response> {
  const { supabase } = await authenticateRequest()
  if (!supabase) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }

  const parsed = fileParams.safeParse(await params)
  if (!parsed.success) {
    return Response.json(
      { error: "Invalid project or file ID" },
      { status: 400 }
    )
  }
  const { projectId, fileId } = parsed.data

  const { data: file, error } = await supabase
    .from("project_files")
    .delete()
    .eq("project_id", projectId)
    .eq("id", fileId)
    .select("id")
    .maybeSingle()
  if (error) {
    return Response.json(
      { error: "Failed to delete project file" },
      { status: 500 }
    )
  }
  if (!file) {
    return Response.json({ error: "Project file not found" }, { status: 404 })
  }

  return new Response(null, { status: 204 })
}
