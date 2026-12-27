import { signChatFiles, SIGNED_URL_TTL_SECONDS } from "@/lib/attachment-storage"
import { authenticateRequest } from "@/lib/auth/authenticate-request"

const REDIRECT_CACHE_SECONDS = SIGNED_URL_TTL_SECONDS / 2

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ path: string[] }> }
): Promise<Response> {
  const { supabase } = await authenticateRequest()
  if (!supabase) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { path } = await params
  const [signedUrl] = await signChatFiles(supabase, [path.join("/")])
  if (!signedUrl) {
    return Response.json({ error: "File not found" }, { status: 404 })
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: signedUrl,
      "Cache-Control": `private, max-age=${REDIRECT_CACHE_SECONDS}`,
    },
  })
}
