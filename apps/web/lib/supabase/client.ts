import type { Database } from "@niro/shared/database.types"
import { createBrowserClient } from "@supabase/ssr"
import { supabaseKey, supabaseUrl } from "./config"

export function createClient() {
  return createBrowserClient<Database>(supabaseUrl, supabaseKey)
}
