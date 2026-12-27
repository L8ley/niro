import { ChatRequestError, UsageLimitError } from "@/lib/api"
import {
  AUTH_DAILY_MESSAGE_LIMIT,
  AUTH_DAILY_MESSAGE_LIMIT_PRO,
  DAILY_FILE_UPLOAD_LIMIT,
  DAILY_FILE_UPLOAD_LIMIT_PRO,
  DAILY_IMAGE_GENERATION_LIMIT,
  DAILY_IMAGE_GENERATION_LIMIT_PRO,
  DAILY_LIMIT_PRO_MODELS,
  DAILY_VOICE_INPUT_LIMIT,
  DAILY_VOICE_INPUT_LIMIT_PRO,
} from "@/lib/config"
import { createSupabaseAdmin } from "@/lib/supabase/admin"
import type { SupabaseClientType } from "@/lib/supabase/types"

const quotas = {
  message: {
    limit: AUTH_DAILY_MESSAGE_LIMIT,
    premiumLimit: AUTH_DAILY_MESSAGE_LIMIT_PRO,
    error: "You've reached today's message limit.",
  },
  pro: {
    limit: DAILY_LIMIT_PRO_MODELS,
    premiumLimit: DAILY_LIMIT_PRO_MODELS,
    error: "Daily premium-model message limit reached.",
  },
  image: {
    limit: DAILY_IMAGE_GENERATION_LIMIT,
    premiumLimit: DAILY_IMAGE_GENERATION_LIMIT_PRO,
    error: "Daily image generation limit reached.",
  },
  upload: {
    limit: DAILY_FILE_UPLOAD_LIMIT,
    premiumLimit: DAILY_FILE_UPLOAD_LIMIT_PRO,
    error: "Daily file upload limit reached",
  },
  voice: {
    limit: DAILY_VOICE_INPUT_LIMIT,
    premiumLimit: DAILY_VOICE_INPUT_LIMIT_PRO,
    error: "Daily voice input limit reached.",
  },
}

type Quota = keyof typeof quotas
type ReleasableQuota = Extract<Quota, "image" | "upload" | "voice">

export async function readDailyUsage(
  supabase: SupabaseClientType,
  userId: string,
  now: Date
) {
  const { data, error } = await supabase
    .from("users")
    .select(
      "daily_message_count, daily_reset, daily_pro_message_count, daily_pro_reset, daily_image_count, daily_image_reset, daily_upload_count, daily_upload_reset, daily_voice_count, daily_voice_reset, premium"
    )
    .eq("id", userId)
    .maybeSingle()

  if (error) {
    throw new ChatRequestError(500, "Couldn't load usage. Please try again.", {
      cause: error,
    })
  }
  if (!data) throw new Error("User record not found")

  const today = now.toISOString().split("T")[0]
  const premium = data.premium === true

  function usage(kind: Quota, count: number | null, reset: string | null) {
    const policy = quotas[kind]
    const isToday =
      reset && new Date(reset).toISOString().split("T")[0] === today
    return {
      error: policy.error,
      count: isToday ? (count ?? 0) : 0,
      limit: premium ? policy.premiumLimit : policy.limit,
    }
  }

  return {
    premium,
    message: usage("message", data.daily_message_count, data.daily_reset),
    pro: usage("pro", data.daily_pro_message_count, data.daily_pro_reset),
    image: usage("image", data.daily_image_count, data.daily_image_reset),
    upload: usage("upload", data.daily_upload_count, data.daily_upload_reset),
    voice: usage("voice", data.daily_voice_count, data.daily_voice_reset),
  }
}

export async function consumeDailyUsage(
  userId: string,
  kind: Quota
): Promise<string> {
  const policy = quotas[kind]
  const { data, error } = await createSupabaseAdmin().rpc(
    "consume_daily_usage",
    {
      p_user_id: userId,
      p_kind: kind,
      p_limit: policy.limit,
      p_premium_limit: policy.premiumLimit,
    }
  )
  if (error) {
    throw new ChatRequestError(
      503,
      "Couldn't record usage. Please try again.",
      { cause: error }
    )
  }
  if (!data) throw new UsageLimitError(policy.error)
  return data
}

export async function releaseDailyUsage(
  userId: string,
  kind: ReleasableQuota,
  claimedAt: string
): Promise<void> {
  const { error } = await createSupabaseAdmin().rpc("release_daily_usage", {
    p_user_id: userId,
    p_kind: kind,
    p_claimed_at: claimedAt,
  })
  if (error) throw new Error("Failed to release usage", { cause: error })
}
