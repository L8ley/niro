"use client"

import { Banner } from "@/app/components/banner"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { APP_NAME } from "@/lib/config"
import { Check, Info } from "@phosphor-icons/react"
import { ResponsiveDialog } from "../responsive-dialog"

const TITLE = `About ${APP_NAME}`
const HIGHLIGHTS = [
  "Switch between many models in one place",
  "Use your own OpenRouter API key",
  "Works with Claude, OpenAI, Gemini and others",
]

export function AppInfoTrigger({
  trigger = (
    <DropdownMenuItem>
      <Info aria-hidden />
      {TITLE}
    </DropdownMenuItem>
  ),
}: {
  trigger?: React.JSX.Element
}): React.JSX.Element {
  return (
    <ResponsiveDialog
      title={TITLE}
      description="An open source AI chat app"
      trigger={trigger}
      dialogClassName="rounded-3xl"
    >
      <div className="group-data-[side=bottom]/drawer-content:px-4 group-data-[side=bottom]/drawer-content:pt-4">
        <Banner picture="valley" className="h-32" />
      </div>
      <div className="space-y-4 p-8">
        <h3 className="text-2xl font-semibold">Welcome to {APP_NAME}</h3>
        <p className="text-foreground/80">
          {APP_NAME} is an open source interface for chatting with AI models.
        </p>
        <ul className="text-foreground/70 space-y-2">
          {HIGHLIGHTS.map((highlight) => (
            <li key={highlight} className="flex gap-2">
              <Check aria-hidden className="mt-1 size-4 shrink-0" />
              {highlight}
            </li>
          ))}
        </ul>
      </div>
    </ResponsiveDialog>
  )
}
