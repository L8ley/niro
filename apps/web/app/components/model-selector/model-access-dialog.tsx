"use client"

import { UpgradeLink } from "@/app/components/layout/settings/account/subscription-section"
import { openSettings } from "@/app/components/layout/settings/navigation"
import { Button } from "@/components/ui/button"
import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { PREMIUM_PRICE } from "@/lib/config"
import { useModelCatalog } from "@/lib/model-store/provider"
import { useUser } from "@/lib/user-store/provider"
import type { ModelConfig } from "@niro/shared/models/types"
import { Dialog } from "@ui-sdk/react/dialog"
import Image from "next/image"

type ModelAccessProps = {
  model: ModelConfig
  alternative?: ModelConfig
  isReturning: boolean
  onClose: () => void
  onChoose: (modelId: string) => void
}

export function ModelAccessDialog({
  model,
  alternative,
  isReturning,
  onClose,
  onChoose,
}: ModelAccessProps) {
  const { refreshAll } = useModelCatalog()
  const { isBillingEnabled, isTaxAddedAtCheckout } = useUser()
  const choice = model.accessible ? model : alternative
  const openApiKeys = () => {
    onClose()
    openSettings("apikeys", model.id)
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      presentation="auto"
    >
      <DialogContent className="*:data-[slot=dialog-close]:bg-background max-h-[85dvh] gap-0 overflow-y-auto rounded-3xl p-0 shadow-xs *:data-[slot=dialog-close]:rounded-full *:data-[slot=dialog-close]:p-1 sm:max-w-md">
        <Image
          src="/banner_mountains.jpg"
          alt=""
          width={448}
          height={128}
          sizes="(max-width: 639px) 100vw, 448px"
          className="h-32 w-full object-cover"
        />
        <div className="space-y-4 p-6">
          <DialogHeader className="sm:text-center">
            <DialogTitle className="leading-tight text-balance">
              Use {model.name}
            </DialogTitle>
            <DialogDescription>
              {model.accessible
                ? "This model is now available."
                : isBillingEnabled
                  ? `$${PREMIUM_PRICE}/month${isTaxAddedAtCheckout ? " plus tax," : ""} or your own OpenRouter key. Daily limits apply.`
                  : "Add your own OpenRouter key. Daily limits apply."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            {!model.accessible && (
              <>
                {isBillingEnabled && <UpgradeLink modelId={model.id} />}
                <Button variant="outline" onClick={openApiKeys}>
                  Add API key
                </Button>
                {isReturning && (
                  <Button variant="link" onClick={() => void refreshAll()}>
                    Check access
                  </Button>
                )}
              </>
            )}
            {choice && (
              <Button
                className="h-auto min-h-10 whitespace-normal"
                variant={model.accessible ? "default" : "ghost"}
                onClick={() => {
                  onChoose(choice.id)
                  onClose()
                }}
              >
                Use {choice.name}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
