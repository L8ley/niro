import { updateSession } from "@/lib/supabase/middleware"
import { NextResponse, type NextRequest } from "next/server"

function isCsrfValid(request: NextRequest): boolean {
  if (!["POST", "PUT", "DELETE", "PATCH"].includes(request.method)) return true

  if (
    request.method === "POST" &&
    request.nextUrl.pathname === "/api/stripe/webhook"
  ) {
    return true
  }

  const secFetchSite = request.headers.get("sec-fetch-site")
  if (secFetchSite) {
    return secFetchSite !== "cross-site"
  }

  // Fallback for browsers that don't send Sec-Fetch-Site: validate Origin
  const origin = request.headers.get("origin")
  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host")
  if (origin && host) {
    try {
      return new URL(origin).host === host
    } catch {
      return false
    }
  }

  return false
}

export async function middleware(request: NextRequest) {
  if (!isCsrfValid(request)) {
    return new NextResponse("CSRF validation failed", { status: 403 })
  }

  const response = await updateSession(request)
  response.headers.set("Content-Security-Policy", createContentSecurityPolicy())
  return response
}

function createContentSecurityPolicy(): string {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseOrigins = supabaseUrl ? [new URL(supabaseUrl).origin] : []
  const realtimeOrigins = supabaseOrigins.map((origin) =>
    origin.replace(/^http/, "ws")
  )
  const isOfficialDeployment = process.env.NIRO_OFFICIAL === "true"
  const embedOrigins = [
    ...(process.env.VERCEL ? ["https://vercel.live"] : []),
    ...(isOfficialDeployment ? ["https://app.termly.io"] : []),
  ]
  // Next.js needs eval for fast refresh in development.
  const evalSources =
    process.env.NODE_ENV === "development" ? ["'unsafe-eval'"] : []

  const directives = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      ...evalSources,
      ...embedOrigins,
    ],
    "frame-src": ["'self'", ...embedOrigins],
    "frame-ancestors": ["'none'"],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": [
      "'self'",
      "data:",
      "blob:",
      "https://www.google.com",
      "https://lh3.googleusercontent.com",
      ...supabaseOrigins,
    ],
    "connect-src": [
      "'self'",
      "wss:",
      ...supabaseOrigins,
      ...realtimeOrigins,
      ...(isOfficialDeployment
        ? [
            "https://app.termly.io",
            "https://us.consent.api.termly.io",
            "https://eu.consent.api.termly.io",
          ]
        : []),
    ],
  }

  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${sources.join(" ")}`)
    .join("; ")
}

export const config = {
  runtime: "nodejs",
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}
