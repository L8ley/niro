import { createSupabaseAdmin } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import type { Tables } from "@niro/shared/database.types"
import type Stripe from "stripe"

type BillingUser = Pick<
  Tables<"users">,
  "id" | "premium" | "stripe_customer_id" | "stripe_sync_version"
> & { email?: string }

export async function getBillingUser(): Promise<BillingUser | null> {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const claims = data?.claims
  if (!claims?.sub || claims.is_anonymous) return null

  const { data: user, error } = await supabase
    .from("users")
    .select("premium, stripe_customer_id, stripe_sync_version")
    .eq("id", claims.sub)
    .single()

  if (error) throw error
  return { ...user, id: claims.sub, email: claims.email }
}

export async function createBillingCustomer(
  stripe: Stripe,
  user: BillingUser
): Promise<string | null> {
  const { id } = await stripe.customers.create(
    { email: user.email, metadata: { user_id: user.id } },
    { idempotencyKey: `niro-customer-${user.id}-${user.stripe_sync_version}` }
  )
  // Subscription events can arrive before Checkout completes.
  const { data: linked, error } = await createSupabaseAdmin()
    .from("users")
    .update({ stripe_customer_id: id })
    .eq("id", user.id)
    .is("stripe_customer_id", null)
    .eq("stripe_sync_version", user.stripe_sync_version)
    .eq("premium", false)
    .select("stripe_customer_id")
    .maybeSingle()
  if (error) throw error
  return linked?.stripe_customer_id ?? null
}
