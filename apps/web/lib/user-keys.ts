import { decryptKey } from "@/lib/encryption"
import type { SupabaseClientType } from "@/lib/supabase/types"

export async function getUserKey(
  supabase: SupabaseClientType,
  userId: string,
  provider: "openrouter"
): Promise<string | null> {
  const { data: savedKey, error } = await supabase
    .from("user_keys")
    .select("encrypted_key, iv")
    .eq("user_id", userId)
    .eq("provider", provider)
    .maybeSingle()

  if (error) {
    console.error("Couldn't look up a saved API key:", error)
    return null
  }
  if (!savedKey) return null

  try {
    return decryptKey(savedKey.encrypted_key, savedKey.iv)
  } catch (error) {
    console.error("Couldn't decrypt a saved API key:", error)
    return null
  }
}
