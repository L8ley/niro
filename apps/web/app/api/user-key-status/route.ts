import { authenticateRequest } from "@/lib/auth/authenticate-request"

export async function GET(): Promise<Response> {
  try {
    const { userId, supabase } = await authenticateRequest()
    if (!userId || !supabase) {
      return Response.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: savedKey, error } = await supabase
      .from("user_keys")
      .select("provider")
      .eq("user_id", userId)
      .eq("provider", "openrouter")
      .maybeSingle()
    if (error) {
      console.error("Couldn't check for a saved API key:", error)
      return Response.json(
        { error: "Failed to check API key status" },
        { status: 500 }
      )
    }

    return Response.json({ openrouter: savedKey !== null })
  } catch (error) {
    console.error("Unexpected error while checking for an API key:", error)
    return Response.json({ error: "Internal server error" }, { status: 500 })
  }
}
