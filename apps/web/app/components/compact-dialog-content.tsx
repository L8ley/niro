"use client"

import { DialogContent } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { X } from "@phosphor-icons/react"
import { DialogClose } from "@ui-sdk/react/dialog"

type CompactDialogContentProps = {
  children: React.ReactNode
  className?: string
  closeClassName?: string
}

export function CompactDialogContent({
  children,
  className,
  closeClassName,
}: CompactDialogContentProps): React.JSX.Element {
  return (
    <DialogContent
      showCloseButton={false}
      className={cn(
        "block max-h-[calc(100dvh-2rem)] max-w-[min(28rem,calc(100%-2rem))] overflow-x-hidden overflow-y-auto p-0 shadow-xs sm:max-w-md",
        className
      )}
    >
      {children}
      <DialogClose
        aria-label="Close"
        className={cn(
          "bg-background focus-visible:ring-ring absolute top-4 right-4 flex size-6 items-center justify-center rounded-full outline-none focus-visible:ring-2",
          closeClassName
        )}
      >
        <X aria-hidden className="size-4" />
      </DialogClose>
    </DialogContent>
  )
}
