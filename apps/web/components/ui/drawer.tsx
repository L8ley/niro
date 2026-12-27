"use client"

import { cn } from "@/lib/utils"
import {
  DrawerBackdrop,
  DrawerContent as DrawerPrimitiveContent,
  DrawerDescription as DrawerPrimitiveDescription,
  DrawerTitle as DrawerPrimitiveTitle,
} from "@ui-sdk/react/drawer"
import * as React from "react"

function DrawerContent({
  className,
  children,
  ...props
}: Omit<
  React.ComponentProps<typeof DrawerPrimitiveContent>,
  "className" | "children"
> & {
  className?: string
  children?: React.ReactNode
}) {
  return (
    <>
      <DrawerBackdrop className="bg-background/50 fixed inset-0 backdrop-blur-sm" />
      <DrawerPrimitiveContent
        className={cn(
          "group/drawer-content bg-background flex h-auto min-h-0 flex-col",
          "data-[side=top]:max-h-[80dvh] data-[side=top]:w-full data-[side=top]:rounded-b-lg data-[side=top]:border-b",
          "data-[side=bottom]:max-h-[80dvh] data-[side=bottom]:w-full data-[side=bottom]:rounded-t-lg data-[side=bottom]:border-t",
          "data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=right]:sm:max-w-sm",
          "data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=left]:sm:max-w-sm",
          className
        )}
        {...props}
      >
        <div
          aria-hidden
          className="bg-muted mx-auto mt-4 hidden h-2 w-[100px] shrink-0 rounded-full group-data-[side=bottom]/drawer-content:block"
        />
        {children}
      </DrawerPrimitiveContent>
    </>
  )
}

function DrawerHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-header"
      className={cn("flex flex-col gap-1.5 p-4", className)}
      {...props}
    />
  )
}

function DrawerTitle({
  className,
  ...props
}: Omit<React.ComponentProps<typeof DrawerPrimitiveTitle>, "className"> & {
  className?: string
}) {
  return (
    <DrawerPrimitiveTitle
      className={cn("text-foreground font-semibold", className)}
      {...props}
    />
  )
}

function DrawerDescription({
  className,
  ...props
}: Omit<
  React.ComponentProps<typeof DrawerPrimitiveDescription>,
  "className"
> & {
  className?: string
}) {
  return (
    <DrawerPrimitiveDescription
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  )
}

export { DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription }
