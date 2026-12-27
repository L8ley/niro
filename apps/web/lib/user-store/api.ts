import { createClient } from "@/lib/supabase/client"
import { subscribeToRowUpdates } from "@/lib/supabase/realtime"
import type { Tables } from "@niro/shared/database.types"

export async function fetchUserProfile(
  userId: string
): Promise<Tables<"users"> | null> {
  const { data, error } = await createClient()
    .from("users")
    .select("*")
    .eq("id", userId)
    .maybeSingle()

  if (error) throw error
  return data
}

/** Sends one column, because the database rejects changes to most others. */
export async function saveFavoriteModels(
  userId: string,
  modelIds: string[]
): Promise<void> {
  const { error } = await createClient()
    .from("users")
    .update({ favorite_models: modelIds })
    .eq("id", userId)

  if (error) throw error
}

export async function signOutUser(): Promise<void> {
  // Supabase signs out every device unless told otherwise.
  const { error } = await createClient().auth.signOut({ scope: "local" })
  if (error) throw error
}

export function subscribeToUserUpdates(
  userId: string,
  onUpdate: (user: Partial<Tables<"users">>) => void
): () => void {
  return subscribeToRowUpdates(
    { table: "users", filter: `id=eq.${userId}` },
    onUpdate
  )
}
