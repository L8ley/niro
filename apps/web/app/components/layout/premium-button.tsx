"use client"

import { Button } from "@/components/ui/button"
import { useUser } from "@/lib/user-store/provider"
import { Crown } from "@phosphor-icons/react"
import { openSettings } from "./settings/navigation"

export function PremiumButton() {
  const { isBillingEnabled, user } = useUser()

  if (!isBillingEnabled || !user || user.premium) {
    return null
  }

  return (
    <Button
      onClick={() => openSettings("account")}
      variant="outline"
      size="sm"
      className="text-foreground h-8 gap-1.5 border-yellow-500/20 bg-gradient-to-r from-yellow-500/10 to-orange-500/10 text-xs font-medium hover:border-yellow-500/40 hover:from-yellow-500/20 hover:to-orange-500/20"
    >
      <Crown
        className="size-3 text-yellow-600 dark:text-yellow-500"
        weight="fill"
      />
      Premium
    </Button>
  )
}
