"use client"

import { Banner } from "@/app/components/banner"
import { CompactDialogContent } from "@/app/components/compact-dialog-content"
import { GoogleSignIn, SignInPolicies } from "@/app/components/sign-in"
import { DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Dialog, DialogTrigger } from "@ui-sdk/react/dialog"

type DialogAuthProps = {
  open?: boolean
  setOpen?: (open: boolean) => void
  trigger?: React.JSX.Element
}

export function DialogAuth({
  open,
  setOpen,
  trigger,
}: DialogAuthProps): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger render={trigger} />}
      <CompactDialogContent className="rounded-3xl">
        <Banner picture="valley" className="h-32 sm:h-36" />
        <div className="space-y-6 p-6 sm:p-8">
          <div className="space-y-3">
            <DialogTitle className="text-2xl tracking-tight">
              Sign in to start chatting
            </DialogTitle>
            <DialogDescription className="text-base leading-relaxed">
              Continue with Google to send messages and save your chats.
            </DialogDescription>
          </div>
          <GoogleSignIn />
          <SignInPolicies />
        </div>
      </CompactDialogContent>
    </Dialog>
  )
}
