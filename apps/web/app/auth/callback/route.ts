import { authErrorUrl } from "@/lib/auth/errors"
import { DEFAULT_FAVORITE_MODELS } from "@/lib/config"
import { getSiteOrigin } from "@/lib/site-origin"
import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

const UNIQUE_VIOLATION = "23505"

export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url)
  const origin = getSiteOrigin(request)

  const code = searchParams.get("code")
  if (!code) {
    return NextResponse.redirect(authErrorUrl(origin, "missing_code"))
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) {
    console.error("Couldn't exchange the sign-in code:", error)
    return NextResponse.redirect(authErrorUrl(origin, "sign_in_failed"))
  }

  const { id, email } = data.user
  if (!id || !email) {
    return NextResponse.redirect(authErrorUrl(origin, "missing_account"))
  }

  const { error: profileError } = await supabase.from("users").insert({
    id,
    email,
    created_at: new Date().toISOString(),
    message_count: 0,
    premium: false,
    favorite_models: DEFAULT_FAVORITE_MODELS,
  })
  // A returning person already has a row, which has to stay as it is.
  if (profileError && profileError.code !== UNIQUE_VIOLATION) {
    console.error("Couldn't create the user's profile:", profileError)
  }

  return NextResponse.redirect(getDestination(searchParams.get("next"), origin))
}

function getDestination(next: string | null, origin: string): URL {
  const home = new URL("/?signedIn=1", origin)
  // The URL parser reads "//host" and "/\host" as another site's address.
  if (!next || !/^\/(?![/\\])/.test(next) || !URL.canParse(next, origin)) {
    return home
  }

  const destination = new URL(next, origin)
  return destination.origin === origin ? destination : home
}
