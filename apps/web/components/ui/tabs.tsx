"use client"

import { cn } from "@/lib/utils"
import * as TabsPrimitive from "@ui-sdk/react/tabs"
import * as React from "react"

function TabsList({
  className,
  ...props
}: Omit<React.ComponentProps<typeof TabsPrimitive.TabsList>, "className"> & {
  className?: string
}) {
  return (
    <TabsPrimitive.TabsList
      className={cn(
        "bg-muted text-muted-foreground inline-flex h-10 items-center justify-center rounded-md p-1",
        className
      )}
      {...props}
    />
  )
}

function TabsTab({
  className,
  ...props
}: Omit<React.ComponentProps<typeof TabsPrimitive.TabsTab>, "className"> & {
  className?: string
}) {
  return (
    <TabsPrimitive.TabsTab
      className={cn(
        "ring-offset-background focus-visible:ring-ring data-selected:text-foreground data-selected:bg-accent inline-flex items-center justify-center rounded-sm px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-all focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

function TabsPanel({
  className,
  ...props
}: Omit<React.ComponentProps<typeof TabsPrimitive.TabsPanel>, "className"> & {
  className?: string
}) {
  return (
    <TabsPrimitive.TabsPanel
      className={cn(
        "ring-offset-background focus-visible:ring-ring mt-2 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
        className
      )}
      {...props}
    />
  )
}

export { TabsList, TabsTab, TabsPanel }
