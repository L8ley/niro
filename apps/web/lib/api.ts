import { DAILY_LIMIT_REACHED, getNextDailyResetAt } from "@/lib/daily-usage"
import { SupabaseClient } from "@supabase/supabase-js"

// Only messages explicitly written for the caller may cross the chat API boundary.
export class ChatRequestError extends Error {
  readonly code: string

  constructor(
    readonly statusCode: number,
    message: string,
    options?: ErrorOptions & { code?: string }
  ) {
    super(message, options)
    this.code = options?.code ?? "REQUEST_ERROR"
  }
}

export class UsageLimitError extends Error {
  readonly code = DAILY_LIMIT_REACHED
  readonly resetAt: string

  constructor(message: string, now = new Date()) {
    super(message)
    this.resetAt = getNextDailyResetAt(now)
  }
}

export async function signInWithGoogle(
  supabase: SupabaseClient
): Promise<{ provider: string; url: string }> {
  const origin =
    process.env.NODE_ENV === "development"
      ? "http://localhost:3000"
      : window.location.origin

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback`,
      queryParams: { access_type: "offline", prompt: "consent" },
    },
  })

  if (error) throw error
  return data
}
