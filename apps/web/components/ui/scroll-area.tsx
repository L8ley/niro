"use client"

import { cn } from "@/lib/utils"
import * as ScrollAreaPrimitive from "@ui-sdk/react/scroll-area"
import * as React from "react"

function ScrollArea({
  className,
  children,
  ...props
}: Omit<
  React.ComponentProps<typeof ScrollAreaPrimitive.ScrollArea>,
  "children" | "className"
> & {
  className?: string
  children?: React.ReactNode
}) {
  return (
    <ScrollAreaPrimitive.ScrollArea
      className={cn("relative", className)}
      {...props}
    >
      <ScrollAreaPrimitive.ScrollAreaViewport className="ring-ring/10 dark:ring-ring/20 dark:outline-ring/40 outline-ring/50 size-full rounded-[inherit] transition-[color,box-shadow] focus-visible:ring-4 focus-visible:outline-1">
        <ScrollAreaPrimitive.ScrollAreaContent>
          {children}
        </ScrollAreaPrimitive.ScrollAreaContent>
      </ScrollAreaPrimitive.ScrollAreaViewport>
      <ScrollAreaPrimitive.ScrollAreaScrollbar
        orientation="vertical"
        className="h-full w-2.5 touch-none border-l border-l-transparent p-px opacity-0 transition-opacity select-none data-visible:opacity-100"
      >
        <ScrollAreaPrimitive.ScrollAreaThumb className="bg-border rounded-full" />
      </ScrollAreaPrimitive.ScrollAreaScrollbar>
    </ScrollAreaPrimitive.ScrollArea>
  )
}

export { ScrollArea }
