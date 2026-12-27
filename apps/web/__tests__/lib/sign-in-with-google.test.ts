import { signInWithGoogle } from "@/lib/api"
import { AuthError, createClient } from "@supabase/supabase-js"
import { afterEach, expect, it, vi } from "vitest"

const supabase = createClient("https://project.supabase.test", "test-key", {
  auth: { persistSession: false },
})

afterEach(() => vi.restoreAllMocks())

it("asks Google for lasting access and returns to this site's callback", async () => {
  const started = { provider: "google" as const, url: "https://google.test" }
  const signIn = vi
    .spyOn(supabase.auth, "signInWithOAuth")
    .mockResolvedValue({ data: started, error: null })

  await expect(signInWithGoogle(supabase)).resolves.toEqual(started)
  expect(signIn).toHaveBeenCalledExactlyOnceWith({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
      queryParams: { access_type: "offline", prompt: "consent" },
    },
  })
})

it("passes on the reason sign-in couldn't start", async () => {
  const error = new AuthError("Provider is not enabled")
  vi.spyOn(supabase.auth, "signInWithOAuth").mockResolvedValue({
    data: { provider: "google", url: null },
    error,
  })

  await expect(signInWithGoogle(supabase)).rejects.toBe(error)
})
