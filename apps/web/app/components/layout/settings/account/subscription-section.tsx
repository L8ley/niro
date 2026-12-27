"use client"

import { buttonVariants } from "@/components/ui/button"
import {
  APP_NAME,
  AUTH_DAILY_MESSAGE_LIMIT_PRO,
  DAILY_FILE_UPLOAD_LIMIT_PRO,
  DAILY_IMAGE_GENERATION_LIMIT_PRO,
  DAILY_LIMIT_PRO_MODELS,
  DAILY_VOICE_INPUT_LIMIT_PRO,
  PREMIUM_ORIGINAL_PRICE,
  PREMIUM_PRICE,
} from "@/lib/config"
import { useUser } from "@/lib/user-store/provider"
import { ArrowUpRightIcon } from "@phosphor-icons/react"
import { usePathname } from "next/navigation"

export function SubscriptionSection(): React.JSX.Element | null {
  const { isBillingEnabled, user } = useUser()
  if (!isBillingEnabled || !user) return null

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-medium">Current plan</h3>
          <p className="text-muted-foreground text-xs">
            {user.premium ? `${APP_NAME} Premium` : "Free"}
          </p>
        </div>
        {user.premium && user.stripe_customer_id && (
          <a
            href="/portal"
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "min-h-10 md:min-h-8",
            })}
          >
            Manage subscription
            <ArrowUpRightIcon aria-hidden />
          </a>
        )}
      </div>
      {!user.premium && <PremiumOffer />}
    </section>
  )
}

export function UpgradeLink({ modelId }: { modelId?: string }) {
  const path = usePathname()
  const params = new URLSearchParams()
  if (path !== "/") params.set("returnTo", path)
  if (modelId) params.set("requestedModel", modelId)
  return (
    <a
      href={params.size ? `/checkout?${params}` : "/checkout"}
      className={buttonVariants({
        size: "sm",
        className: "min-h-10 md:min-h-8",
      })}
    >
      Upgrade to Premium
      <ArrowUpRightIcon aria-hidden />
    </a>
  )
}

function PremiumOffer() {
  const { features, isTaxAddedAtCheckout } = useUser()
  const dailyLimits = [
    `${AUTH_DAILY_MESSAGE_LIMIT_PRO} free-model messages`,
    `${DAILY_LIMIT_PRO_MODELS} premium-model messages`,
    ...(features.hasImageGeneration
      ? [`${DAILY_IMAGE_GENERATION_LIMIT_PRO} image generations`]
      : []),
    `${DAILY_VOICE_INPUT_LIMIT_PRO} voice recordings`,
    `${DAILY_FILE_UPLOAD_LIMIT_PRO} file uploads`,
  ]
  return (
    <div className="bg-muted/25 mt-3 space-y-3 rounded-xl border p-4">
      <h4 className="text-sm font-semibold">{APP_NAME} Premium</h4>
      <p className="text-muted-foreground text-sm leading-relaxed">
        {dailyLimits.slice(0, -1).join(", ")} and {dailyLimits.at(-1)} per day.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-baseline gap-1.5">
          <s className="text-muted-foreground text-xs">
            ${PREMIUM_ORIGINAL_PRICE}
          </s>
          <span className="font-semibold">${PREMIUM_PRICE}</span>
          <span className="text-muted-foreground text-xs">
            {isTaxAddedAtCheckout ? "/ month plus tax" : "/ month"}
          </span>
        </span>
        <UpgradeLink />
      </div>
    </div>
  )
}
