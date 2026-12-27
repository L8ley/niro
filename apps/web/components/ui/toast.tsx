"use client"

import { CheckCircle, Info, Warning } from "@phosphor-icons/react/dist/ssr"
import {
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
} from "@ui-sdk/react/toast"
import { buttonVariants } from "./button"

function Toaster() {
  return (
    <ToastRegion
      side="top"
      align="center"
      expanded
      data-agent-hidden
      className="fixed top-[calc(env(safe-area-inset-top,0px)+1rem)] w-[min(356px,calc(100vw-2rem))]"
    >
      {(notification) => (
        <Toast className="border-input bg-popover relative mb-3 flex [translate:var(--toast-swipe-x,0px)_var(--toast-swipe-y,0px)] items-center overflow-hidden rounded-xl border p-4 shadow-xs backdrop-blur-xl transition-[translate,opacity] select-none data-ending-style:opacity-0 data-starting-style:opacity-0 data-swiping:transition-none motion-reduce:transition-opacity">
          <div className="flex min-w-0 flex-1 items-center">
            {(notification.type === "error" ||
              notification.type === "warning") && (
              <Warning
                aria-hidden="true"
                className="text-primary mr-3 size-4 shrink-0"
              />
            )}
            {notification.type === "info" && (
              <Info
                aria-hidden="true"
                className="text-primary mr-3 size-4 shrink-0"
              />
            )}
            {notification.type === "success" && (
              <CheckCircle
                aria-hidden="true"
                className="text-primary mr-3 size-4 shrink-0"
              />
            )}
            <div className="w-full">
              <ToastTitle className="text-foreground text-sm font-medium" />
              <ToastDescription className="text-muted-foreground mt-1 text-sm" />
            </div>
          </div>
          {notification.cancel && (
            <ToastClose
              action={notification.cancel.onCancel}
              className={buttonVariants({
                variant: "ghost",
                size: "sm",
                className: "ml-3",
              })}
            >
              {notification.cancel.label}
            </ToastClose>
          )}
          <ToastAction
            className={buttonVariants({
              variant: "secondary",
              size: "sm",
              className: "ml-3",
            })}
          />
        </Toast>
      )}
    </ToastRegion>
  )
}

export { Toaster }
