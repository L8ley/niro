"use client"

import { cn } from "@/lib/utils"
import {
  TooltipArrow,
  TooltipContent as TooltipPrimitiveContent,
} from "@ui-sdk/react/tooltip"
import * as React from "react"

function TooltipContent({
  className,
  sideOffset = 4,
  children,
  ...props
}: Omit<
  React.ComponentProps<typeof TooltipPrimitiveContent>,
  "className" | "children"
> & {
  className?: string
  children?: React.ReactNode
}) {
  return (
    <TooltipPrimitiveContent
      sideOffset={sideOffset}
      className={cn(
        "bg-primary text-primary-foreground w-fit origin-(--transform-origin) rounded-md px-3 py-1.5 text-xs font-medium text-balance transition-[opacity,scale] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none",
        className
      )}
      {...props}
    >
      {children}
      <TooltipArrow className="bg-primary size-2 rotate-45" />
    </TooltipPrimitiveContent>
  )
}

export { TooltipContent }
