"use client"

import { Banner } from "@/app/components/banner"
import {
  GoogleButton,
  SignInError,
  useGoogleSignIn,
} from "@/app/components/sign-in"
import { PopoverContent } from "@/components/ui/popover"
import { PopoverTitle } from "@ui-sdk/react/popover"

export function PopoverContentAuth(): React.JSX.Element {
  return (
    <PopoverContent
      side="top"
      align="start"
      className="w-[300px] overflow-hidden rounded-xl p-0"
    >
      <Banner picture="lake" className="h-32" />
      <SignInPrompt />
    </PopoverContent>
  )
}

// Inside the content, so closing the popover forgets an earlier error.
function SignInPrompt() {
  const { state, signIn } = useGoogleSignIn()

  return (
    <>
      <SignInError state={state} />
      <div className="space-y-3 p-3">
        <PopoverTitle className="text-primary text-base font-medium">
          Sign in to start chatting
        </PopoverTitle>
        <GoogleButton state={state} signIn={signIn} isCompact />
      </div>
    </>
  )
}
