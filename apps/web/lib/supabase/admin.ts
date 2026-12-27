import "server-only"
import type { Database } from "@niro/shared/database.types"
import { createClient } from "@supabase/supabase-js"
import { supabaseUrl } from "./config"

export function createSupabaseAdmin() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) throw new Error("Missing Supabase service role key")
  return createClient<Database>(supabaseUrl, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}
