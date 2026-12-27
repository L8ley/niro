import { getNextDailyResetAt } from "@/lib/daily-usage"
import type { SupabaseClientType } from "@/lib/supabase/types"
import { readDailyUsage } from "@/lib/usage"

export async function getDailyUsage(
  supabase: SupabaseClientType,
  userId: string
) {
  const now = new Date()
  const { message, pro, image, upload, voice } = await readDailyUsage(
    supabase,
    userId,
    now
  )

  return {
    dailyCount: message.count,
    dailyProCount: pro.count,
    dailyImageCount: image.count,
    dailyFileUploadCount: upload.count,
    dailyVoiceCount: voice.count,
    dailyLimit: message.limit,
    imageLimit: image.limit,
    fileUploadLimit: upload.limit,
    voiceLimit: voice.limit,
    resetAt: getNextDailyResetAt(now),
  }
}
