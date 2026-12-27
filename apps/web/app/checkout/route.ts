import { createHash } from "node:crypto"
import { getPremiumSubscription, getStripeBilling } from "@/lib/billing/stripe"
import { createBillingCustomer, getBillingUser } from "@/lib/billing/user"
import { getSiteOrigin } from "@/lib/site-origin"
import { PREMIUM_PRICE } from "@niro/shared/config/limits"
import { NextResponse, type NextRequest } from "next/server"

const CENTS_PER_DOLLAR = 100
const CHECKOUT_REUSE_MS = 60_000

export async function GET(request: NextRequest): Promise<Response> {
  const billing = getStripeBilling()
  if (!billing) return new Response("Billing unavailable", { status: 503 })

  const user = await getBillingUser()
  const origin = getSiteOrigin(request)
  if (!user) return NextResponse.redirect(new URL("/auth", origin))
  const { pathname, search, searchParams } = request.nextUrl
  const portal = new URL("/portal", origin)
  if (user.premium) {
    return NextResponse.redirect(user.stripe_customer_id ? portal : origin)
  }

  const { stripe, priceId, usesManagedPayments } = billing
  const price = await stripe.prices.retrieve(priceId)
  if (
    !price.active ||
    price.currency !== "usd" ||
    price.transform_quantity !== null ||
    price.unit_amount !== PREMIUM_PRICE * CENTS_PER_DOLLAR ||
    price.recurring?.interval !== "month" ||
    price.recurring.interval_count !== 1 ||
    price.recurring.usage_type !== "licensed"
  ) {
    return new Response("Premium price unavailable", { status: 503 })
  }

  const path = searchParams.get("returnTo")
  const returnPath = path && /^\/(c|p)\/[a-zA-Z0-9-]+$/.test(path) ? path : "/"
  const destination = new URL(returnPath, origin)
  const modelId = searchParams.get("requestedModel")
  if (modelId) destination.searchParams.set("requestedModel", modelId)
  const success = new URL(destination)
  success.searchParams.set("checkout", "success")

  let customer = user.stripe_customer_id
  if (customer) {
    const subscription = await getPremiumSubscription(
      stripe,
      customer,
      price.product
    )
    if (
      subscription.status === "active" ||
      subscription.status === "recoverable"
    ) {
      return NextResponse.redirect(portal)
    }

    for await (const session of stripe.checkout.sessions.list({
      ...(subscription.status === "incomplete"
        ? { subscription: subscription.id }
        : { customer }),
      status: "open",
      expand: ["data.line_items"],
    })) {
      const hasMatchingReturn =
        subscription.status === "incomplete"
          ? session.cancel_url?.startsWith(origin + "/") &&
            session.success_url?.startsWith(origin + "/")
          : session.cancel_url === destination.href &&
            session.success_url === success.href
      const items = session.line_items?.data
      if (
        session.url &&
        session.mode === "subscription" &&
        session.customer === customer &&
        session.client_reference_id === user.id &&
        Boolean(session.managed_payments?.enabled) === usesManagedPayments &&
        hasMatchingReturn &&
        items?.length === 1 &&
        items[0].quantity === 1 &&
        items[0].price?.id === priceId
      ) {
        return NextResponse.redirect(session.url)
      }
    }
    // An incomplete first invoice can still be paid after Checkout closes.
    if (subscription.status === "incomplete")
      return NextResponse.redirect(portal)
  } else {
    customer = await createBillingCustomer(stripe, user)
    if (!customer) {
      return NextResponse.redirect(new URL(pathname + search, origin))
    }
  }

  const checkoutWindow = Math.floor(Date.now() / CHECKOUT_REUSE_MS)
  const idempotencyKey = createHash("sha256")
    .update(
      JSON.stringify([
        customer,
        priceId,
        usesManagedPayments,
        destination.href,
        user.stripe_sync_version,
        checkoutWindow,
      ])
    )
    .digest("hex")
  const session = await stripe.checkout.sessions.create(
    {
      mode: "subscription",
      // Stripe accounts can turn Managed Payments on by default, so always set it.
      managed_payments: { enabled: usesManagedPayments },
      ...(!usesManagedPayments && {
        currency: price.currency,
        adaptive_pricing: { enabled: false },
      }),
      customer,
      client_reference_id: user.id,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: success.href,
      cancel_url: destination.href,
    },
    { idempotencyKey }
  )
  if (!session.url) throw new Error("Missing Stripe Checkout URL")
  return NextResponse.redirect(session.url)
}
