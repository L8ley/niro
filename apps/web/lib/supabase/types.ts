import type { Database } from "@niro/shared/database.types"
import type { SupabaseClient } from "@supabase/supabase-js"

export type SupabaseClientType = SupabaseClient<Database>
