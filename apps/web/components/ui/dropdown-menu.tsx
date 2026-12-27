"use client"

import { cn } from "@/lib/utils"
import { MenuContent, MenuItem, MenuSeparator } from "@ui-sdk/react/menu"
import type { ComponentProps } from "react"

function DropdownMenuContent({
  className,
  sideOffset = 4,
  ...props
}: Omit<ComponentProps<typeof MenuContent>, "className"> & {
  className?: string
}) {
  return (
    <MenuContent
      sideOffset={sideOffset}
      className={cn(
        "bg-popover text-popover-foreground max-h-(--available-height) min-w-32 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-md border p-1 shadow-md transition-[opacity,scale] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none",
        className
      )}
      {...props}
    />
  )
}

function DropdownMenuItem({
  className,
  ...props
}: Omit<ComponentProps<typeof MenuItem>, "className"> & {
  className?: string
}) {
  return (
    <MenuItem
      className={cn(
        "data-highlighted:bg-accent data-highlighted:text-accent-foreground data-destructive:text-destructive data-destructive:data-highlighted:bg-destructive/10 [&_svg:not([class*='text-'])]:text-muted-foreground relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  )
}

function DropdownMenuSeparator({
  className,
  ...props
}: Omit<ComponentProps<typeof MenuSeparator>, "className"> & {
  className?: string
}) {
  return (
    <MenuSeparator
      className={cn("bg-border -mx-1 my-1 h-px", className)}
      {...props}
    />
  )
}

export { DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator }
