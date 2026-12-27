import { noFeatures } from "@/__tests__/features"
import "@/__tests__/ui-sdk-setup"
import { ModelsSettings } from "@/app/components/layout/settings/models/models-settings"
import { ModelProvider, useModelCatalog } from "@/lib/model-store/provider"
import { toast } from "@/lib/toast"
import { UserProvider, useUser } from "@/lib/user-store/provider"
import type { UserProfile } from "@/lib/user/types"
import type { Tables } from "@niro/shared/database.types"
import type { ModelConfig } from "@niro/shared/models/types"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import {
  act,
  cleanup,
  fireEvent,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react"
import type { PropsWithChildren, ReactNode } from "react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const supabase = vi.hoisted(() => ({
  select: vi.fn(),
  update: vi.fn(),
  signOut: vi.fn(),
}))

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => ({ select: supabase.select, update: supabase.update }),
    auth: { signOut: supabase.signOut },
  }),
}))
vi.mock("@/lib/supabase/realtime", () => ({
  subscribeToRowUpdates: (
    _source: unknown,
    onUpdate: typeof publishUserUpdate
  ) => {
    publishUserUpdate = onUpdate
    return () => {}
  },
}))
vi.mock("@/lib/toast", () => ({ toast: vi.fn() }))
vi.mock("@/lib/providers", () => ({ PROVIDERS: [] }))
vi.mock("@/lib/user-preference-store/provider", () => ({
  useUserPreferences: () => ({ isModelHidden: () => false }),
}))
vi.mock("motion/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("motion/react")>()),
  Reorder: {
    Group: ({
      values,
      onReorder,
      children,
    }: {
      values: ModelConfig[]
      onReorder: (models: ModelConfig[]) => void
      children: ReactNode
    }) => (
      <div>
        <button type="button" onClick={() => onReorder([...values].reverse())}>
          Reverse favorites
        </button>
        {children}
      </div>
    ),
    Item: ({ children }: PropsWithChildren) => <div>{children}</div>,
  },
}))

const initialUser: UserProfile = {
  id: "user-1",
  email: "user@example.com",
  display_name: "User",
  profile_image: "",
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

const googleUser: UserProfile = {
  ...initialUser,
  display_name: "Ada",
  profile_image: "https://example.org/ada.png",
}

const queryClients: QueryClient[] = []
let publishUserUpdate: (newData: Partial<Tables<"users">>) => void

function renderFavorites(showSettings = false, user = initialUser) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  })
  queryClient.setQueryData(
    ["models"],
    ["first", "second", "third"].map(
      (id): ModelConfig => ({
        id,
        name: id,
        provider: "OpenRouter",
        providerId: "openrouter",
        baseProviderId: "openrouter",
      })
    )
  )
  queryClients.push(queryClient)

  function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={queryClient}>
        <UserProvider
          initialUser={user}
          features={noFeatures}
          isBillingEnabled={false}
          isTaxAddedAtCheckout={false}
        >
          <ModelProvider>
            {showSettings && <ModelsSettings />}
            {children}
          </ModelProvider>
        </UserProvider>
      </QueryClientProvider>
    )
  }

  return renderHook(
    () => ({
      selector: useModelCatalog(),
      profile: useUser(),
    }),
    { wrapper: Wrapper }
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  supabase.select.mockImplementation(() => ({
    eq: () => ({
      maybeSingle: async () => ({ data: initialUser, error: null }),
    }),
  }))
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ openrouter: false }))
  )
})

afterEach(() => {
  cleanup()
  for (const queryClient of queryClients.splice(0)) queryClient.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it("restores the previous favorites when saving fails", async () => {
  const save = Promise.withResolvers<{ error: Error }>()
  supabase.update.mockReturnValue({ eq: () => save.promise })
  const { result } = renderFavorites(true)

  fireEvent.click(screen.getAllByTitle("Remove from favorites")[0])
  await screen.findByText("Your favorites (1)")
  expect(result.current.selector.favoriteModels).toEqual(["second"])
  expect(result.current.profile.user?.favorite_models).toEqual(["second"])

  act(() => publishUserUpdate({ display_name: "Updated name" }))
  await act(async () => save.resolve({ error: new Error("Write failed") }))
  await screen.findByText("Your favorites (2)")
  expect(toast).toHaveBeenCalledWith({
    title: "Couldn't save your favorite models",
    description: "Write failed",
  })
  expect(result.current.selector.favoriteModels).toEqual(["first", "second"])
  expect(result.current.profile.user?.display_name).toBe("Updated name")
})

it("shows realtime favorite changes in settings and the selector", async () => {
  const { result } = renderFavorites(true)

  act(() => publishUserUpdate({ favorite_models: ["third"] }))

  await screen.findByText("Your favorites (1)")
  expect(result.current.selector.favoriteModels).toEqual(["third"])
  expect(supabase.select).not.toHaveBeenCalled()
})

it("keeps the sign-in name and photo when a profile update has none", async () => {
  const { result } = renderFavorites(false, googleUser)

  act(() =>
    publishUserUpdate({
      display_name: null,
      profile_image: null,
      premium: true,
    })
  )

  await waitFor(() => expect(result.current.profile.user?.premium).toBe(true))
  expect(result.current.profile.user).toEqual({ ...googleUser, premium: true })
})

it("keeps the sign-in name and photo when a refreshed profile has none", async () => {
  const row = {
    ...initialUser,
    display_name: null,
    profile_image: null,
    premium: true,
  }
  supabase.select.mockReturnValue({
    eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }),
  })
  const { result } = renderFavorites(false, googleUser)

  await act(() => result.current.profile.refreshUser())

  await waitFor(() => expect(result.current.profile.user?.premium).toBe(true))
  expect(result.current.profile.user).toEqual({ ...googleUser, premium: true })
})

it("keeps the profile when a refresh fails", async () => {
  supabase.select.mockReturnValue({
    eq: () => ({
      maybeSingle: async () => ({ data: null, error: { message: "Offline" } }),
    }),
  })
  const { result } = renderFavorites(false, googleUser)

  await act(() => result.current.profile.refreshUser())
  expect(supabase.select).toHaveBeenCalled()
  act(() => publishUserUpdate({ premium: true }))

  await waitFor(() =>
    expect(result.current.profile.user).toEqual({
      ...googleUser,
      premium: true,
    })
  )
})

it("shows the user as signed out when a refresh finds no profile", async () => {
  supabase.select.mockReturnValue({
    eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
  })
  const { result } = renderFavorites(false, googleUser)

  await act(() => result.current.profile.refreshUser())

  await waitFor(() => expect(result.current.profile.user).toBeNull())
})

it.each(["add", "remove"])(
  "folds a pending reorder into an immediate %s",
  async (action) => {
    vi.useFakeTimers()
    const saveForUser = vi.fn(async () => ({ error: null }))
    supabase.update.mockReturnValue({ eq: saveForUser })
    const { result } = renderFavorites(true)

    fireEvent.click(screen.getByRole("button", { name: "Reverse favorites" }))
    await act(() => vi.advanceTimersByTimeAsync(100))
    expect(result.current.selector.favoriteModels).toEqual(["second", "first"])
    expect(supabase.update).not.toHaveBeenCalled()

    const expected =
      action === "add" ? ["second", "first", "third"] : ["second"]
    const button =
      action === "add"
        ? screen.getByTitle("Add to favorites")
        : screen.getAllByTitle("Remove from favorites")[1]
    fireEvent.click(button)
    await act(() => vi.advanceTimersByTimeAsync(1000))

    expect(supabase.update).toHaveBeenCalledExactlyOnceWith({
      favorite_models: expected,
    })
    expect(saveForUser).toHaveBeenCalledExactlyOnceWith("id", initialUser.id)
    expect(result.current.selector.favoriteModels).toEqual(expected)
  }
)

it("debounces repeated reorders and restores the saved order after a failed write", async () => {
  vi.useFakeTimers()
  supabase.update.mockReturnValue({
    eq: async () => ({ error: new Error("Write failed") }),
  })
  const { result } = renderFavorites(true, {
    ...initialUser,
    favorite_models: ["first", "unavailable", "second"],
  })
  const reverse = screen.getByRole("button", { name: "Reverse favorites" })

  fireEvent.click(reverse)
  await act(() => vi.advanceTimersByTimeAsync(400))
  fireEvent.click(reverse)
  await act(() => vi.advanceTimersByTimeAsync(100))
  fireEvent.click(reverse)
  await act(() => vi.advanceTimersByTimeAsync(400))
  expect(supabase.update).not.toHaveBeenCalled()
  expect(result.current.selector.favoriteModels).toEqual([
    "second",
    "unavailable",
    "first",
  ])

  await act(() => vi.advanceTimersByTimeAsync(200))
  expect(supabase.update).toHaveBeenCalledExactlyOnceWith({
    favorite_models: ["second", "unavailable", "first"],
  })
  expect(result.current.selector.favoriteModels).toEqual([
    "first",
    "unavailable",
    "second",
  ])
})

it.each([
  { firstError: null, savedFavorites: ["second"] },
  {
    firstError: new Error("First write failed"),
    savedFavorites: ["first", "second"],
  },
])(
  "serializes overlapping writes and rolls back to $savedFavorites",
  async ({ firstError, savedFavorites }) => {
    const firstSave = Promise.withResolvers<{ error: Error | null }>()
    const secondSave = Promise.withResolvers<{ error: Error }>()
    supabase.update
      .mockReturnValueOnce({ eq: () => firstSave.promise })
      .mockReturnValueOnce({ eq: () => secondSave.promise })
    const { result } = renderFavorites()

    await act(async () =>
      result.current.profile.updateFavoriteModels(() => ["second"])
    )
    expect(supabase.update).toHaveBeenCalledTimes(1)
    await act(async () =>
      result.current.profile.updateFavoriteModels(() => ["second", "third"])
    )
    expect(supabase.update).toHaveBeenCalledTimes(1)
    await waitFor(() =>
      expect(result.current.selector.favoriteModels).toEqual([
        "second",
        "third",
      ])
    )

    await act(async () => firstSave.resolve({ error: firstError }))
    expect(supabase.update).toHaveBeenLastCalledWith({
      favorite_models: ["second", "third"],
    })
    expect(result.current.selector.favoriteModels).toEqual(["second", "third"])
    expect(toast).not.toHaveBeenCalled()
    await act(async () =>
      secondSave.resolve({ error: new Error("Write failed") })
    )

    await waitFor(() => {
      expect(result.current.selector.favoriteModels).toEqual(savedFavorites)
    })
  }
)

it("applies profile refreshes without reverting an overlapping favorite save", async () => {
  const save = Promise.withResolvers<{ error: null }>()
  const refresh = Promise.withResolvers<{ data: UserProfile; error: null }>()
  supabase.update.mockReturnValue({ eq: () => save.promise })
  supabase.select.mockReturnValue({
    eq: () => ({ maybeSingle: () => refresh.promise }),
  })
  const { result } = renderFavorites()

  await act(async () =>
    result.current.profile.updateFavoriteModels(() => ["second"])
  )
  const refreshing = result.current.profile.refreshUser()
  expect(supabase.select).toHaveBeenCalledWith("*")
  await act(async () => save.resolve({ error: null }))
  await act(async () => {
    refresh.resolve({ data: { ...initialUser, premium: true }, error: null })
    await refreshing
  })

  await waitFor(() => expect(result.current.profile.user?.premium).toBe(true))
  expect(result.current.selector.favoriteModels).toEqual(["second"])
})
