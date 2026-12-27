import "server-only"
import { z } from "zod"

const billingConfig = z.object({
  secretKey: z.string().regex(/^(sk|rk)_(test|live)_\S+$/),
  webhookSecret: z.string().regex(/^whsec_\S+$/),
  priceId: z.string().regex(/^price_\w+$/),
  usesManagedPayments: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
})

export type BillingConfig = z.infer<typeof billingConfig> & { isLive: boolean }

export function getBillingConfig(): BillingConfig | null {
  const { data } = billingConfig.safeParse({
    secretKey: process.env.STRIPE_SECRET_KEY,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
    priceId: process.env.STRIPE_PRICE_ID,
    usesManagedPayments: process.env.STRIPE_MANAGED_PAYMENTS || undefined,
  })
  if (!data) return null
  const isLive = data.secretKey.includes("_live_")
  if (isLive && process.env.VERCEL_ENV !== "production") return null
  return { ...data, isLive }
}
