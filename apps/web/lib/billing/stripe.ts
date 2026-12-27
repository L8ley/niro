import "server-only"
import Stripe from "stripe"
import { getBillingConfig, type BillingConfig } from "./config"

type StripeBilling = Omit<BillingConfig, "secretKey"> & { stripe: Stripe }

export function getStripeBilling(): StripeBilling | null {
  const config = getBillingConfig()
  if (!config) return null
  const { secretKey, ...billing } = config
  return {
    ...billing,
    stripe: new Stripe(secretKey, {
      httpClient: Stripe.createFetchHttpClient(),
    }),
  }
}

type PremiumSubscription =
  | { status: "active" | "recoverable" | "none" }
  | { status: "incomplete"; id: string }

// Changing the amount takes a new Stripe price, so match the product to keep
// subscribers who pay an earlier price.
export async function getPremiumSubscription(
  stripe: Stripe,
  customer: string,
  product: Stripe.Price["product"]
): Promise<PremiumSubscription> {
  let pending: PremiumSubscription = { status: "none" }
  for await (const subscription of stripe.subscriptions.list({ customer })) {
    if (!subscription.items.data.some(({ price }) => price.product === product))
      continue
    switch (subscription.status) {
      case "active":
      case "trialing":
        return { status: "active" }
      case "past_due":
      case "unpaid":
      case "paused":
        pending = { status: "recoverable" }
        break
      case "incomplete":
        if (pending.status === "none") {
          pending = { status: "incomplete", id: subscription.id }
        }
    }
  }
  return pending
}
