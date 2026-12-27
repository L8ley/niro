"use client"

import { Button } from "@/components/ui/button"
import { signInWithGoogle } from "@/lib/api"
import { PRIVACY_URL, TERMS_URL } from "@/lib/config"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"
import Image from "next/image"
import { useEffect, useState } from "react"

type SignInState =
  | { status: "idle" | "connecting" }
  | { status: "failed"; message: string }

type GoogleSignInState = {
  state: SignInState
  signIn: () => Promise<void>
}

export function useGoogleSignIn(): GoogleSignInState {
  const [state, setState] = useState<SignInState>({ status: "idle" })

  useEffect(() => {
    // The Back button can restore this page exactly as it was left: connecting.
    function resetRestoredPage(event: PageTransitionEvent) {
      if (event.persisted) setState({ status: "idle" })
    }

    window.addEventListener("pageshow", resetRestoredPage)
    return () => window.removeEventListener("pageshow", resetRestoredPage)
  }, [])

  async function signIn() {
    setState({ status: "connecting" })
    try {
      const { url } = await signInWithGoogle(createClient())
      window.location.assign(url)
    } catch (error) {
      console.error("Couldn't sign in with Google:", error)
      setState({
        status: "failed",
        message:
          error instanceof Error && error.message
            ? error.message
            : "Something unexpected went wrong. Try again.",
      })
    }
  }

  return { state, signIn }
}

export function SignInError({
  state,
  className,
}: {
  state: SignInState
  className?: string
}): React.JSX.Element | null {
  if (state.status !== "failed") return null

  return (
    <p
      role="alert"
      className={cn(
        "bg-destructive/10 text-destructive p-3 text-sm [overflow-wrap:anywhere]",
        className
      )}
    >
      {state.message}
    </p>
  )
}

export function GoogleButton({
  state,
  signIn,
  isCompact = false,
}: GoogleSignInState & { isCompact?: boolean }): React.JSX.Element {
  const isConnecting = state.status === "connecting"
  const markSize = isCompact ? 16 : 20

  return (
    <Button
      variant={isCompact ? "secondary" : "default"}
      className={cn(
        "w-full text-base",
        isCompact ? "h-10 gap-4" : "h-12 gap-3 rounded-xl"
      )}
      disabled={isConnecting}
      onClick={() => void signIn()}
    >
      <Image
        src="https://www.google.com/favicon.ico"
        alt=""
        width={markSize}
        height={markSize}
      />
      {isConnecting ? "Connecting…" : "Continue with Google"}
    </Button>
  )
}

export function GoogleSignIn(): React.JSX.Element {
  const { state, signIn } = useGoogleSignIn()

  return (
    <>
      <SignInError state={state} className="rounded-xl" />
      <GoogleButton state={state} signIn={signIn} />
    </>
  )
}

export function SignInPolicies(): React.JSX.Element {
  return (
    <p className="text-muted-foreground mx-auto max-w-sm px-4 text-center text-xs leading-6 text-balance">
      By continuing, you accept our{" "}
      <PolicyLink href={TERMS_URL}>Terms of Service</PolicyLink> and{" "}
      <PolicyLink href={PRIVACY_URL}>Privacy Policy</PolicyLink>.
    </p>
  )
}

function PolicyLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-foreground underline-offset-4 hover:underline"
    >
      {children}
    </a>
  )
}
