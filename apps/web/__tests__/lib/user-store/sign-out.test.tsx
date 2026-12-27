import { noFeatures } from "@/__tests__/features"
import { UserProvider, useUser } from "@/lib/user-store/provider"
import type { UserProfile } from "@/lib/user/types"
import type { Tables } from "@niro/shared/database.types"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import type { PropsWithChildren } from "react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const supabase = vi.hoisted(() => ({
  loadProfile: vi.fn(),
  saveProfile: vi.fn(),
  signOut: vi.fn(),
  listeners: new Set<unknown>(),
}))

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: supabase.loadProfile }) }),
      update: (row: object) => ({ eq: () => supabase.saveProfile(row) }),
    }),
    auth: { signOut: supabase.signOut },
  }),
}))
vi.mock("@/lib/supabase/realtime", () => ({
  subscribeToRowUpdates: (_source: unknown, onUpdate: unknown) => {
    supabase.listeners.add(onUpdate)
    return () => supabase.listeners.delete(onUpdate)
  },
}))
vi.mock("@/lib/toast", () => ({ toast: vi.fn() }))

const row: Tables<"users"> = {
  id: "user-1",
  email: "ada@example.com",
  display_name: null,
  profile_image: null,
  favorite_models: ["first", "second"],
  created_at: null,
  daily_message_count: null,
  daily_reset: null,
  daily_upload_count: 0,
  daily_upload_reset: null,
  daily_voice_count: 0,
  daily_voice_reset: null,
  message_count: null,
  premium: false,
  last_active_at: null,
  daily_pro_message_count: null,
  daily_pro_reset: null,
  daily_image_count: null,
  daily_image_reset: null,
  stripe_customer_id: null,
  stripe_sync_version: 0,
}
const ada: UserProfile = { ...row, display_name: "Ada", profile_image: "" }

function renderUser(initialUser: UserProfile | null) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  })
  return renderHook(useUser, {
    wrapper: ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>
        <UserProvider
          initialUser={initialUser}
          features={noFeatures}
          isBillingEnabled={false}
          isTaxAddedAtCheckout={false}
        >
          {children}
        </UserProvider>
      </QueryClientProvider>
    ),
  }).result
}

beforeEach(() => {
  supabase.loadProfile.mockResolvedValue({ data: row, error: null })
  supabase.saveProfile.mockResolvedValue({ error: null })
  supabase.signOut.mockResolvedValue({ error: null })
})

afterEach(() => {
  cleanup()
  supabase.listeners.clear()
  vi.useRealTimers()
  vi.resetAllMocks()
})

it("starts signed out without asking for a profile", () => {
  const result = renderUser(null)

  expect(result.current.user).toBeNull()
  expect(supabase.loadProfile).not.toHaveBeenCalled()
  expect(supabase.listeners.size).toBe(0)
})

it("forgets the profile and stops listening after signing out", async () => {
  const result = renderUser(ada)
  expect(result.current.user).toEqual(ada)
  expect(supabase.listeners.size).toBe(1)

  await act(() => result.current.signOut())

  await waitFor(() => expect(result.current.user).toBeNull())
  expect(supabase.listeners.size).toBe(0)
})

it("signs out only this device", async () => {
  const result = renderUser(ada)

  await act(() => result.current.signOut())

  expect(supabase.signOut).toHaveBeenCalledExactlyOnceWith({ scope: "local" })
})

it("keeps the person signed in and reports it when signing out fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {})
  supabase.signOut.mockResolvedValue({ error: new Error("Offline") })
  const result = renderUser(ada)

  await act(() => expect(result.current.signOut()).rejects.toThrow())

  expect(result.current.user).toEqual(ada)
})

it("ignores a profile refresh that finishes after signing out", async () => {
  const load = Promise.withResolvers<unknown>()
  supabase.loadProfile.mockReturnValue(load.promise)
  const result = renderUser(ada)

  let refresh: Promise<void> | undefined
  act(() => {
    refresh = result.current.refreshUser()
  })
  await act(() => result.current.signOut())
  await act(async () => {
    load.resolve({ data: row, error: null })
    await refresh
  })

  await waitFor(() => expect(result.current.user).toBeNull())
})

it("doesn't save a waiting favorites reorder after signing out", async () => {
  vi.useFakeTimers()
  const result = renderUser(ada)

  act(() =>
    result.current.updateFavoriteModels((ids) => ids.toReversed(), "debounced")
  )
  await act(async () => {
    await result.current.signOut()
    await vi.advanceTimersByTimeAsync(5000)
  })

  expect(supabase.saveProfile).not.toHaveBeenCalled()
  expect(result.current.user).toBeNull()
})
