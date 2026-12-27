import { authenticateRequest } from "@/lib/auth/authenticate-request"
import { getDailyUsage } from "./api"

export async function GET() {
  const { userId, supabase } = await authenticateRequest()
  if (!userId || !supabase) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
    })
  }

  try {
    const usage = await getDailyUsage(supabase, userId)
    return new Response(JSON.stringify(usage), { status: 200 })
  } catch (err: unknown) {
    console.error("Failed to load daily usage:", err)
    return new Response(
      JSON.stringify({ error: "Failed to load daily usage" }),
      { status: 500 }
    )
  }
}
