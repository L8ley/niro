"use client"

import { cn } from "@/lib/utils"
import { PopoverContent as PopoverPrimitiveContent } from "@ui-sdk/react/popover"
import * as React from "react"

function PopoverContent({
  className,
  align = "center",
  sideOffset = 4,
  ...props
}: Omit<React.ComponentProps<typeof PopoverPrimitiveContent>, "className"> & {
  className?: string
}) {
  return (
    <PopoverPrimitiveContent
      align={align}
      sideOffset={sideOffset}
      className={cn(
        "bg-popover text-popover-foreground w-72 origin-(--transform-origin) rounded-md border p-4 shadow-md outline-hidden transition-[opacity,scale] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none",
        className
      )}
      {...props}
    />
  )
}

export { PopoverContent }
