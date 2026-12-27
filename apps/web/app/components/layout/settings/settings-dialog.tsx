"use client"

import { buttonVariants } from "@/components/ui/button"
import { DialogContent, DialogTitle } from "@/components/ui/dialog"
import { TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs"
import { connectionsQueryOptions } from "@/lib/connectors/client"
import { useBreakpoint } from "@/lib/hooks/use-breakpoint"
import { useUser } from "@/lib/user-store/provider"
import {
  ChartBarIcon,
  CubeIcon,
  KeyIcon,
  PlugsConnectedIcon,
  SlidersHorizontalIcon,
  UserCircleIcon,
} from "@phosphor-icons/react"
import { useQueryClient } from "@tanstack/react-query"
import { Dialog, DialogClose } from "@ui-sdk/react/dialog"
import { Tabs } from "@ui-sdk/react/tabs"
import { useEffect } from "react"
import { AccountManagement } from "./account/account-management"
import { SubscriptionSection } from "./account/subscription-section"
import { UserProfile } from "./account/user-profile"
import { ByokSection } from "./apikeys/byok-section"
import { AppearanceSettings } from "./appearance/appearance-settings"
import { Connectors } from "./connections/connectors"
import { ModelsSettings } from "./models/models-settings"
import { MemorySettings } from "./preferences/memory-settings"
import { UsageSection } from "./usage/usage-section"

const sections = [
  {
    value: "account",
    label: "Account",
    icon: UserCircleIcon,
    panel: (
      <>
        <UserProfile />
        <SubscriptionSection />
        <AccountManagement />
      </>
    ),
  },
  {
    value: "usage",
    label: "Usage",
    icon: ChartBarIcon,
    panel: <UsageSection />,
  },
  {
    value: "preferences",
    label: "Preferences",
    icon: SlidersHorizontalIcon,
    panel: (
      <>
        <AppearanceSettings />
        <MemorySettings />
      </>
    ),
  },
  {
    value: "models",
    label: "Models",
    icon: CubeIcon,
    panel: <ModelsSettings />,
  },
  {
    value: "connections",
    label: "Connections",
    icon: PlugsConnectedIcon,
    panel: <Connectors />,
  },
  {
    value: "apikeys",
    label: "API Keys",
    icon: KeyIcon,
    panel: <ByokSection />,
  },
] as const

export type SettingsTab = (typeof sections)[number]["value"]

export function getSettingsTab(value: string | null): SettingsTab | undefined {
  if (value === "general") return "account"
  if (value === "appearance") return "preferences"
  return sections.find((section) => section.value === value)?.value
}

export function SettingsDialog({
  open,
  onOpenChange,
  initialTab = "account",
  finalFocus,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialTab?: SettingsTab
  finalFocus: () => HTMLElement | null
}): React.JSX.Element {
  const isMobile = useBreakpoint(768)
  const { user, features } = useUser()
  const userId = user?.id
  const hasConnectors = features.connectors.length > 0
  const visibleSections = sections.filter(
    ({ value }) => value !== "connections" || hasConnectors
  )
  const defaultTab = visibleSections.some(({ value }) => value === initialTab)
    ? initialTab
    : "account"
  const queryClient = useQueryClient()

  useEffect(() => {
    if (open && userId && hasConnectors) {
      void queryClient.prefetchQuery(connectionsQueryOptions(userId))
    }
  }, [hasConnectors, open, queryClient, userId])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        initialFocus='[role="tab"][aria-selected="true"]'
        finalFocus={finalFocus}
        className="flex h-[min(38rem,85dvh)] flex-col gap-0 overflow-hidden p-0 shadow-xl max-sm:h-dvh max-sm:max-w-none max-sm:rounded-none sm:max-w-3xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b px-4 py-2.5 md:px-5 md:py-3">
          <DialogTitle className="text-base font-medium">Settings</DialogTitle>
          <DialogClose
            aria-label="Close settings"
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className: "text-muted-foreground h-10 px-3 text-xs md:h-8",
            })}
          >
            Close
          </DialogClose>
        </div>
        <Tabs
          defaultValue={defaultTab}
          orientation={isMobile ? "horizontal" : "vertical"}
          className="flex min-h-0 flex-1 flex-col data-[orientation=vertical]:flex-row"
        >
          <TabsList
            aria-label="Settings"
            className="bg-muted/25 grid h-auto shrink-0 grid-cols-3 gap-0.5 rounded-none border-b p-1.5 data-[orientation=vertical]:flex data-[orientation=vertical]:w-40 data-[orientation=vertical]:flex-col data-[orientation=vertical]:items-stretch data-[orientation=vertical]:justify-start data-[orientation=vertical]:gap-1 data-[orientation=vertical]:border-r data-[orientation=vertical]:border-b-0 data-[orientation=vertical]:p-2.5"
          >
            {visibleSections.map(({ value, label, icon: Icon }) => (
              <TabsTab
                key={value}
                value={value}
                className="hover:bg-accent/60 flex min-h-11 flex-col gap-1 rounded-lg px-1.5 text-xs transition-colors focus-visible:ring-offset-0 focus-visible:ring-inset data-[orientation=vertical]:min-h-10 data-[orientation=vertical]:flex-row data-[orientation=vertical]:justify-start data-[orientation=vertical]:gap-2.5 data-[orientation=vertical]:px-3 data-[orientation=vertical]:text-sm motion-reduce:transition-none"
              >
                <Icon aria-hidden className="size-4 shrink-0" />
                {label}
              </TabsTab>
            ))}
          </TabsList>
          {visibleSections.map(({ value, panel }) => (
            <TabsPanel
              key={value}
              value={value}
              className="mt-0 min-h-0 min-w-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] focus-visible:ring-offset-0 focus-visible:ring-inset md:px-6 md:pt-6"
            >
              {panel}
            </TabsPanel>
          ))}
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
