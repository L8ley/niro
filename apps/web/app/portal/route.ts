import { getStripeBilling } from "@/lib/billing/stripe"
import { getBillingUser } from "@/lib/billing/user"
import { getSiteOrigin } from "@/lib/site-origin"
import { NextResponse, type NextRequest } from "next/server"

export async function GET(request: NextRequest): Promise<Response> {
  const billing = getStripeBilling()
  if (!billing) return new Response("Billing unavailable", { status: 503 })

  const user = await getBillingUser()
  const origin = getSiteOrigin(request)
  if (!user) return NextResponse.redirect(new URL("/auth", origin))
  if (!user.stripe_customer_id) {
    return new Response("No billing account", { status: 404 })
  }

  const session = await billing.stripe.billingPortal.sessions.create({
    customer: user.stripe_customer_id,
    return_url: origin,
  })
  return NextResponse.redirect(session.url)
}
