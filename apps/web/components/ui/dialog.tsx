"use client"

import { cn } from "@/lib/utils"
import {
  DialogBackdrop,
  DialogClose,
  DialogContent as DialogPrimitiveContent,
  DialogDescription as DialogPrimitiveDescription,
  DialogTitle as DialogPrimitiveTitle,
} from "@ui-sdk/react/dialog"
import { XIcon } from "lucide-react"
import * as React from "react"

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: Omit<
  React.ComponentProps<typeof DialogPrimitiveContent>,
  "className" | "children"
> & {
  className?: string
  children?: React.ReactNode
  showCloseButton?: boolean
}) {
  return (
    <>
      <DialogBackdrop className="bg-primary/20 dark:bg-secondary/20 fixed inset-0 backdrop-blur-xs transition-opacity duration-200 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
      <DialogPrimitiveContent
        className={cn(
          "bg-popover m-0 grid w-full max-w-[calc(100%-2rem)] gap-4 rounded-2xl border p-6 sm:max-w-lg",
          "data-[presentation=dialog]:fixed data-[presentation=dialog]:inset-auto data-[presentation=dialog]:top-1/2 data-[presentation=dialog]:left-1/2 data-[presentation=dialog]:-translate-x-1/2 data-[presentation=dialog]:-translate-y-1/2 data-[presentation=dialog]:transition-[opacity,scale] data-[presentation=dialog]:duration-200 data-[presentation=dialog]:data-ending-style:scale-95 data-[presentation=dialog]:data-ending-style:opacity-0 data-[presentation=dialog]:data-starting-style:scale-95 data-[presentation=dialog]:data-starting-style:opacity-0 motion-reduce:transition-none",
          "data-[presentation=sheet]:max-h-[80dvh] data-[presentation=sheet]:max-w-none data-[presentation=sheet]:rounded-b-none",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogClose
            data-slot="dialog-close"
            className="ring-offset-background focus:ring-ring absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
          >
            <XIcon aria-hidden />
            <span className="sr-only">Close</span>
          </DialogClose>
        )}
      </DialogPrimitiveContent>
    </>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    />
  )
}

function DialogTitle({
  className,
  ...props
}: Omit<React.ComponentProps<typeof DialogPrimitiveTitle>, "className"> & {
  className?: string
}) {
  return (
    <DialogPrimitiveTitle
      className={cn("text-lg leading-none font-semibold", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: Omit<
  React.ComponentProps<typeof DialogPrimitiveDescription>,
  "className"
> & {
  className?: string
}) {
  return (
    <DialogPrimitiveDescription
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  )
}

export {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
}
