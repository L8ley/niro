"use client"

import { cn } from "@/lib/utils"
import {
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
} from "@ui-sdk/react/drawer"
import { XIcon } from "lucide-react"
import * as React from "react"

function SheetContent({
  className,
  children,
  ...props
}: Omit<
  React.ComponentProps<typeof DrawerContent>,
  "className" | "children"
> & {
  className?: string
  children?: React.ReactNode
}) {
  return (
    <>
      <DrawerBackdrop className="fixed inset-0 bg-black/50" />
      <DrawerContent
        className={cn(
          "bg-background flex min-h-0 flex-col gap-4 shadow-lg",
          "data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=right]:sm:max-w-sm",
          "data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=left]:sm:max-w-sm",
          "data-[side=top]:h-auto data-[side=top]:w-full data-[side=top]:border-b",
          "data-[side=bottom]:h-auto data-[side=bottom]:w-full data-[side=bottom]:border-t",
          className
        )}
        {...props}
      >
        {children}
        <DrawerClose className="ring-offset-background focus:ring-ring absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none">
          <XIcon className="size-4" aria-hidden />
          <span className="sr-only">Close</span>
        </DrawerClose>
      </DrawerContent>
    </>
  )
}

export { SheetContent }
