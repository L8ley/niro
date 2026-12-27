import { createClient } from "@/lib/supabase/server"

export async function authenticateRequest() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const claims = data?.claims

  return claims?.sub && !claims.is_anonymous
    ? { userId: claims.sub, supabase }
    : { userId: null, supabase: null }
}
