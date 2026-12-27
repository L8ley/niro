import { ChatRequestError, UsageLimitError } from "@/lib/api"
import { FREE_MODELS_IDS } from "@/lib/config"
import type { SupabaseClientType } from "@/lib/supabase/types"
import { readDailyUsage } from "@/lib/usage"
import { getUserKey } from "@/lib/user-keys"

export async function authorizeChat({
  supabase,
  userId,
  model,
}: {
  supabase: SupabaseClientType
  userId: string
  model: string
}) {
  const now = new Date()
  const [apiKey, usage] = await Promise.all([
    getUserKey(supabase, userId, "openrouter"),
    readDailyUsage(supabase, userId, now),
  ])
  const quota = FREE_MODELS_IDS.includes(model) ? "message" : "pro"
  if (quota === "pro" && !apiKey && !usage.premium) {
    throw new ChatRequestError(
      403,
      "This model requires an OpenRouter API key or Premium subscription. Please add your API key in settings, upgrade to Premium, or use a free model."
    )
  }

  const { count, limit, error } = usage[quota]
  if (count >= limit) throw new UsageLimitError(error, now)
  return { apiKey, quota } as const
}
