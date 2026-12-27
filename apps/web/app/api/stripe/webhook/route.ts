import { getPremiumSubscription, getStripeBilling } from "@/lib/billing/stripe"
import { createSupabaseAdmin } from "@/lib/supabase/admin"
import type Stripe from "stripe"
import { z } from "zod"

const MAX_SYNC_ATTEMPTS = 5

const customerId = z.string().regex(/^cus_\w+$/)

function eventCustomer(event: Stripe.Event): string | null {
  switch (event.type) {
    case "customer.deleted":
      return customerId.parse(event.data.object.id)
    case "checkout.session.completed":
      if (event.data.object.mode !== "subscription") return null
      break
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
      break
    default:
      return null
  }
  const { customer } = event.data.object
  return customerId.parse(
    typeof customer === "string" ? customer : customer?.id
  )
}

async function hasPremium(
  stripe: Stripe,
  customer: string,
  priceId: string
): Promise<boolean> {
  const { product } = await stripe.prices.retrieve(priceId)
  const { status } = await getPremiumSubscription(stripe, customer, product)
  return status === "active"
}

async function syncCustomer(
  stripe: Stripe,
  customer: string,
  priceId: string,
  isDeleted: boolean
): Promise<void> {
  const admin = createSupabaseAdmin()
  for (let attempt = 0; attempt < MAX_SYNC_ATTEMPTS; attempt++) {
    const { data: user, error } = await admin
      .from("users")
      .select("stripe_sync_version")
      .eq("stripe_customer_id", customer)
      .maybeSingle()
    if (error) throw error
    if (!user) return

    const premium = !isDeleted && (await hasPremium(stripe, customer, priceId))

    // No row matches if another delivery saved first. Read both sides again.
    const { data: saved, error: updateError } = await admin
      .from("users")
      .update({
        premium,
        stripe_sync_version: user.stripe_sync_version + 1,
        ...(isDeleted && { stripe_customer_id: null }),
      })
      .eq("stripe_customer_id", customer)
      .eq("stripe_sync_version", user.stripe_sync_version)
      .select("premium")
      .maybeSingle()
    if (updateError) throw updateError
    if (saved) return
  }
  throw new Error("Other deliveries kept updating this customer")
}

export async function POST(request: Request): Promise<Response> {
  const billing = getStripeBilling()
  if (!billing) return new Response("Billing unavailable", { status: 503 })

  const signature = request.headers.get("stripe-signature")
  if (!signature) return new Response("Missing signature", { status: 400 })

  const { stripe, webhookSecret, priceId, isLive } = billing
  let event: Stripe.Event
  let customer: string | null
  try {
    event = await stripe.webhooks.constructEventAsync(
      await request.text(),
      signature,
      webhookSecret
    )
    if (event.livemode !== isLive) return new Response(null, { status: 400 })
    customer = eventCustomer(event)
  } catch {
    return new Response("Invalid Stripe webhook", { status: 400 })
  }

  if (customer === null) return new Response(null)

  try {
    const isDeleted = event.type === "customer.deleted"
    await syncCustomer(stripe, customer, priceId, isDeleted)
  } catch {
    console.error("Failed to sync Stripe event", event.id)
    return new Response("Billing sync failed", { status: 500 })
  }
  return new Response(null)
}
