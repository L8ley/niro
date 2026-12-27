"use client"

import { SignInError } from "@/app/components/sign-in"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { createClient } from "@/lib/supabase/client"
import { useState, type FormEvent } from "react"

const LOCAL_INBOX_URL = "http://localhost:54324"

type EmailSignInState =
  | { status: "idle" | "sending" | "sent" }
  | { status: "failed"; message: string }

// Lets contributors sign in to a local Supabase without a Google OAuth client.
export function EmailSignIn(): React.JSX.Element {
  const [email, setEmail] = useState("")
  const [state, setState] = useState<EmailSignInState>({ status: "idle" })

  async function sendLink(event: FormEvent) {
    event.preventDefault()
    setState({ status: "sending" })
    const { error } = await createClient().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    })
    setState(
      error ? { status: "failed", message: error.message } : { status: "sent" }
    )
  }

  return (
    <form className="space-y-3" onSubmit={sendLink}>
      <Input
        type="email"
        aria-label="Email"
        placeholder="you@example.com"
        required
        value={email}
        onValueChange={setEmail}
      />
      <Button
        type="submit"
        variant="secondary"
        className="w-full"
        disabled={state.status === "sending"}
      >
        Email me a sign-in link
      </Button>
      {state.status === "sent" && (
        <p role="status" className="text-muted-foreground text-sm">
          Link sent. Local Supabase delivers it to{" "}
          <a href={LOCAL_INBOX_URL} className="text-foreground underline">
            your local inbox
          </a>
          .
        </p>
      )}
      {state.status === "failed" && (
        <SignInError state={state} className="rounded-xl" />
      )}
    </form>
  )
}
