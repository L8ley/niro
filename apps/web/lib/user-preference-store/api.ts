import { createClient } from "@/lib/supabase/client"
import {
  convertFromApiFormat,
  convertToApiFormat,
  defaultPreferences,
  preferencesSchema,
  type UserPreferences,
} from "@/lib/user-preference-store/utils"

const GUEST_PREFERENCES_KEY = "user-preferences"
const GUEST_LAYOUT_KEY = "preferred-layout"

export async function fetchPreferences(
  userId: string
): Promise<UserPreferences> {
  const { data, error } = await createClient()
    .from("user_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle()

  if (error) throw error
  return data ? convertFromApiFormat(data) : defaultPreferences
}

/** Saves only the given settings and returns the full saved set. */
export async function savePreferences(
  userId: string,
  changes: Partial<UserPreferences>
): Promise<UserPreferences> {
  const { data, error } = await createClient()
    .from("user_preferences")
    .upsert(
      { user_id: userId, ...convertToApiFormat(changes) },
      { onConflict: "user_id" }
    )
    .select()
    .single()

  if (error) throw error
  return convertFromApiFormat(data)
}

export function readGuestPreferences(): UserPreferences {
  try {
    return preferencesSchema.parse(
      JSON.parse(localStorage.getItem(GUEST_PREFERENCES_KEY) ?? "null")
    )
  } catch {
    // Nothing usable is stored. The layout may still be, under its older key.
    return preferencesSchema.parse({
      layout: localStorage.getItem(GUEST_LAYOUT_KEY),
    })
  }
}

export function saveGuestPreferences(
  changes: Partial<UserPreferences>
): UserPreferences {
  const preferences = { ...readGuestPreferences(), ...changes }
  localStorage.setItem(GUEST_PREFERENCES_KEY, JSON.stringify(preferences))
  localStorage.setItem(GUEST_LAYOUT_KEY, preferences.layout)
  return preferences
}
