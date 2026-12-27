import { createClient } from "@/lib/supabase/server"
import { convertFromApiFormat } from "@/lib/user-preference-store/utils"
import type { UserProfile } from "@/lib/user/types"
import { cache } from "react"

export const getUserProfile = cache(async (): Promise<UserProfile | null> => {
  const supabase = await createClient()
  const {
    data: { user: account },
  } = await supabase.auth.getUser()
  if (!account) return null

  const { data } = await supabase
    .from("users")
    .select("*, user_preferences(*)")
    .eq("id", account.id)
    .maybeSingle()
  if (!data) return null

  const { user_preferences: savedPreferences, ...row } = data
  return {
    ...row,
    display_name: account.user_metadata.name ?? "",
    profile_image: account.user_metadata.avatar_url ?? "",
    preferences: savedPreferences
      ? convertFromApiFormat(savedPreferences)
      : undefined,
  }
})
