"use client"

import { CompactDialogContent } from "@/app/components/compact-dialog-content"
import { DialogDescription, DialogTitle } from "@/components/ui/dialog"
import {
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer"
import { useBreakpoint } from "@/lib/hooks/use-breakpoint"
import { Dialog, DialogTrigger } from "@ui-sdk/react/dialog"
import { Drawer, DrawerTrigger } from "@ui-sdk/react/drawer"

type ResponsiveDialogProps = {
  title: string
  description?: string
  trigger: React.JSX.Element
  open?: boolean
  setOpen?: (open: boolean) => void
  dialogClassName?: string
  closeClassName?: string
  children: React.ReactNode
}

export function ResponsiveDialog({
  title,
  description,
  trigger,
  open,
  setOpen,
  dialogClassName,
  closeClassName,
  children,
}: ResponsiveDialogProps): React.JSX.Element {
  const isPhone = useBreakpoint(768)
  // A trigger can be a menu item, and a closed menu hides everything inside it.
  const container = typeof document === "undefined" ? null : document.body

  if (isPhone) {
    return (
      <Drawer open={open} onOpenChange={setOpen} container={container}>
        <DrawerTrigger render={trigger} />
        <DrawerContent>
          <DrawerTitle className="sr-only">{title}</DrawerTitle>
          {description && (
            <DrawerDescription className="sr-only">
              {description}
            </DrawerDescription>
          )}
          <div className="min-h-0 overflow-y-auto">{children}</div>
        </DrawerContent>
      </Drawer>
    )
  }

  return (
    <Dialog open={open} onOpenChange={setOpen} container={container}>
      <DialogTrigger render={trigger} />
      <CompactDialogContent
        className={dialogClassName}
        closeClassName={closeClassName}
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        {description && (
          <DialogDescription className="sr-only">
            {description}
          </DialogDescription>
        )}
        {children}
      </CompactDialogContent>
    </Dialog>
  )
}
