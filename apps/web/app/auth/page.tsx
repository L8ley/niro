import { BackLink } from "@/app/components/back-link"
import { Banner } from "@/app/components/banner"
import { GoogleSignIn, SignInPolicies } from "@/app/components/sign-in"
import { APP_NAME } from "@/lib/config"
import type { Metadata } from "next"
import { EmailSignIn } from "./email-sign-in"

export const metadata: Metadata = {
  title: "Sign In",
}

export default function AuthPage() {
  return (
    <div className="bg-muted/30 flex min-h-dvh flex-col">
      <header className="p-4">
        <BackLink />
      </header>
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 pt-6 pb-16 sm:px-6">
        <div className="bg-popover w-full max-w-md overflow-hidden rounded-3xl border shadow-xs">
          <Banner picture="valley" className="h-40 sm:h-48" priority />
          <div className="space-y-6 p-6 sm:p-8">
            <div className="space-y-3">
              <h1 className="text-3xl font-semibold tracking-tight">
                Welcome to {APP_NAME}
              </h1>
              <p className="text-muted-foreground leading-relaxed">
                Sign in to send messages and save your chats.
              </p>
            </div>
            <GoogleSignIn />
            {process.env.NODE_ENV === "development" && <EmailSignIn />}
          </div>
        </div>
        <SignInPolicies />
      </main>
    </div>
  )
}
