import type { Database } from "@niro/shared/database.types"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import { supabaseKey, supabaseUrl } from "./config"
import type { SupabaseClientType } from "./types"

export async function createClient(): Promise<SupabaseClientType> {
  const cookieStore = await cookies()

  return createServerClient<Database>(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(renewedCookies) {
        try {
          for (const { name, value, options } of renewedCookies) {
            cookieStore.set(name, value, options)
          }
        } catch {
          // Server components can't write cookies. The middleware has already
          // renewed them for this request.
        }
      },
    },
  })
}
