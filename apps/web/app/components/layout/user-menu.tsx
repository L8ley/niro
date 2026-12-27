"use client"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { TooltipContent } from "@/components/ui/tooltip"
import { useUser } from "@/lib/user-store/provider"
import { Crown, GearSixIcon, SunIcon } from "@phosphor-icons/react"
import { Menu, MenuTrigger } from "@ui-sdk/react/menu"
import { toast } from "@ui-sdk/react/toast"
import { Tooltip, TooltipTrigger } from "@ui-sdk/react/tooltip"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { AppInfoTrigger } from "./app-info/app-info-trigger"
import { FeedbackTrigger } from "./feedback/feedback-trigger"
import { openSettings } from "./settings/navigation"
import { getSettingsTab, SettingsDialog } from "./settings/settings-dialog"

const PAYMENT_TOAST_ID = "payment-received"

export function UserMenu() {
  const { user } = useUser()
  const { replace } = useRouter()
  const searchParams = useSearchParams()
  const profileTrigger = useRef<HTMLButtonElement>(null)
  const [isSettingsOpen, setSettingsOpen] = useState(false)
  const checkoutSucceeded = searchParams.get("checkout") === "success"
  const paymentMessage = user?.premium
    ? "Payment received. Premium is on."
    : "Payment received. Premium access will appear shortly."

  const settingsTab = getSettingsTab(searchParams.get("settings"))

  useEffect(() => {
    if (settingsTab) setSettingsOpen(true)
  }, [settingsTab])

  useEffect(() => {
    if (!checkoutSucceeded) return

    toast.success(paymentMessage, { id: PAYMENT_TOAST_ID })
    const newSearchParams = new URLSearchParams(searchParams.toString())
    newSearchParams.delete("checkout")
    replace(
      newSearchParams.size
        ? `${window.location.pathname}?${newSearchParams}`
        : window.location.pathname
    )
  }, [checkoutSucceeded, paymentMessage, replace, searchParams])

  // Stripe can confirm the payment while the message is still showing.
  useEffect(() => {
    toast.update(PAYMENT_TOAST_ID, paymentMessage)
  }, [paymentMessage])

  if (!user) return null

  const handleSettingsOpenChange = (isOpen: boolean) => {
    setSettingsOpen(isOpen)
    if (isOpen || !settingsTab) return
    const params = new URLSearchParams(searchParams.toString())
    params.delete("settings")
    const query = params.size ? `?${params}` : ""
    replace(`${window.location.pathname}${query}${window.location.hash}`)
  }

  return (
    <>
      <Menu modal={false}>
        <Tooltip>
          <TooltipTrigger
            render={
              <MenuTrigger
                ref={profileTrigger}
                className="relative"
                aria-label="Profile"
              >
                <Avatar aria-hidden>
                  {user.profile_image && (
                    <AvatarImage src={user.profile_image} alt="" />
                  )}
                  <AvatarFallback>{user.display_name.charAt(0)}</AvatarFallback>
                </Avatar>
                {user.premium && (
                  <Badge
                    className="border-background absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full border-2 bg-yellow-500 p-0 shadow-sm"
                    title="Premium"
                  >
                    <Crown className="size-3 text-white" weight="fill" />
                  </Badge>
                )}
              </MenuTrigger>
            }
          />
          <TooltipContent>Profile</TooltipContent>
        </Tooltip>
        <DropdownMenuContent className="w-56" align="end" keepMounted>
          <div className="px-2 py-1.5 text-sm">
            <p className="truncate">{user.display_name}</p>
            <p className="text-muted-foreground truncate">{user.email}</p>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setSettingsOpen(true)}>
            <GearSixIcon aria-hidden className="size-4" />
            Settings
          </DropdownMenuItem>
          {(["account", "preferences"] as const).map((tab) => (
            <DropdownMenuItem
              key={tab}
              className="sm:hidden"
              onSelect={() => openSettings(tab)}
            >
              {tab === "account" ? (
                <Crown aria-hidden />
              ) : (
                <SunIcon aria-hidden />
              )}
              {tab === "account" ? "Plan and billing" : "Appearance"}
            </DropdownMenuItem>
          ))}
          <FeedbackTrigger />
          <AppInfoTrigger />
        </DropdownMenuContent>
      </Menu>
      <SettingsDialog
        open={isSettingsOpen}
        onOpenChange={handleSettingsOpenChange}
        initialTab={settingsTab}
        finalFocus={() => profileTrigger.current}
      />
    </>
  )
}
