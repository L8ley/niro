import { BackLink } from "@/app/components/back-link"
import { buttonVariants } from "@/components/ui/button"
import { SUPPORT_EMAIL } from "@/lib/config"
import { cn } from "@/lib/utils"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { AuthErrorMessage } from "./auth-error-message"

export const metadata: Metadata = {
  title: "Authentication Error",
}

export default function AuthErrorPage() {
  return (
    <div className="flex h-dvh flex-col">
      <header className="p-4">
        <BackLink />
      </header>
      <main className="flex min-h-0 flex-1 overflow-y-auto px-4 sm:px-6">
        <div className="m-auto w-full max-w-md text-center">
          <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">
            Authentication Error
          </h1>
          <p className="bg-destructive/10 text-destructive mt-6 rounded-md p-4 [overflow-wrap:anywhere]">
            <Suspense fallback="Loading…">
              <AuthErrorMessage />
            </Suspense>
          </p>
          <Link
            href="/auth"
            className={cn(
              buttonVariants({ variant: "secondary", size: "lg" }),
              "mt-8 text-base"
            )}
          >
            Try Again
          </Link>
        </div>
      </main>
      <footer className="text-muted-foreground px-4 py-6 text-center text-sm">
        Need help? Email{" "}
        <a
          href={`mailto:${SUPPORT_EMAIL}`}
          className="text-foreground underline-offset-4 hover:underline"
        >
          {SUPPORT_EMAIL}
        </a>
      </footer>
    </div>
  )
}
