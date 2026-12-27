"use client"

import { cn } from "@/lib/utils"
import * as SwitchPrimitive from "@ui-sdk/react/switch"
import * as React from "react"

function Switch({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SwitchPrimitive.Switch>, "className"> & {
  className?: string
}) {
  return (
    <SwitchPrimitive.Switch
      className={cn(
        "peer data-checked:bg-primary bg-input focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/80 dark:data-checked:bg-primary inline-flex h-[1.15rem] w-8 shrink-0 items-center rounded-full border border-transparent shadow-xs outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 motion-safe:transition-colors",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.SwitchThumb className="bg-background dark:bg-foreground dark:data-checked:bg-primary-foreground pointer-events-none block size-4 translate-x-0 rounded-full ring-0 data-checked:translate-x-[calc(100%-2px)] motion-safe:transition-[translate,background-color] rtl:data-checked:-translate-x-[calc(100%-2px)]" />
    </SwitchPrimitive.Switch>
  )
}

export { Switch }
