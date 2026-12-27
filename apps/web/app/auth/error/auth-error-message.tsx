"use client"

import { AUTH_ERRORS } from "@/lib/auth/errors"
import { useSearchParams } from "next/navigation"

const messages = new Map(Object.entries(AUTH_ERRORS))

export function AuthErrorMessage(): string {
  const code = useSearchParams().get("code")
  return (code && messages.get(code)) || AUTH_ERRORS.sign_in_failed
}
