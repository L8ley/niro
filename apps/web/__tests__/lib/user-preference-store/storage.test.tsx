import { toast } from "@/lib/toast"
import {
  UserPreferencesProvider,
  useUserPreferences,
} from "@/lib/user-preference-store/provider"
import {
  defaultPreferences,
  type UserPreferences,
} from "@/lib/user-preference-store/utils"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { JSDOM } from "jsdom"
import type { PropsWithChildren } from "react"
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest"

const PREFERENCES_KEY = "user-preferences"
const LAYOUT_KEY = "preferred-layout"

const database = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn() }))

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: database.load }) }),
      upsert: (row: object) => ({
        select: () => ({ single: () => database.save(row) }),
      }),
    }),
  }),
}))
vi.mock("@/lib/toast", () => ({ toast: vi.fn() }))

const storageWindow = new JSDOM("", { url: "http://localhost" }).window

beforeEach(() => {
  vi.stubGlobal("localStorage", storageWindow.localStorage)
  localStorage.clear()
  database.load.mockResolvedValue({ data: null, error: null })
  database.save.mockImplementation(async (row) => ({ data: row, error: null }))
})
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})
afterAll(() => storageWindow.close())

async function renderPreferences(options: {
  userId?: string
  initialPreferences?: UserPreferences
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  })
  const { result } = renderHook(useUserPreferences, {
    wrapper: ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>
        <UserPreferencesProvider {...options}>
          {children}
        </UserPreferencesProvider>
      </QueryClientProvider>
    ),
  })
  await waitFor(() => expect(result.current.isLoading).toBe(false))
  return result
}

it.each([null, "{not json"])(
  "uses the older layout setting when a guest's saved preferences are %s",
  async (stored) => {
    if (stored) localStorage.setItem(PREFERENCES_KEY, stored)
    localStorage.setItem(LAYOUT_KEY, "sidebar")

    const result = await renderPreferences({})

    expect(result.current.preferences).toEqual({
      ...defaultPreferences,
      layout: "sidebar",
    })
  }
)

it.each([
  { stored: null, expected: defaultPreferences },
  {
    stored: { layout: "sidebar", promptSuggestions: false },
    expected: {
      ...defaultPreferences,
      layout: "sidebar",
      promptSuggestions: false,
    },
  },
  {
    stored: { layout: "wide", hiddenModels: "all", memoryEnabled: true },
    expected: { ...defaultPreferences, memoryEnabled: true },
  },
])(
  "fills gaps in a guest's stored preferences with the defaults: $stored",
  async ({ stored, expected }) => {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(stored))

    const result = await renderPreferences({})

    expect(result.current.preferences).toEqual(expected)
  }
)

it("lets a guest go back to fullscreen but not choose the sidebar", async () => {
  localStorage.setItem(LAYOUT_KEY, "sidebar")
  const result = await renderPreferences({})

  act(() => result.current.setLayout("fullscreen"))
  await waitFor(() =>
    expect(result.current.preferences.layout).toBe("fullscreen")
  )
  expect(localStorage.getItem(LAYOUT_KEY)).toBe("fullscreen")
  expect(JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? "{}")).toEqual(
    defaultPreferences
  )

  act(() => result.current.setLayout("sidebar"))
  act(() => result.current.setPromptSuggestions(false))
  await waitFor(() =>
    expect(result.current.preferences).toEqual({
      ...defaultPreferences,
      promptSuggestions: false,
    })
  )
  expect(database.save).not.toHaveBeenCalled()
})

it("saves only the changed setting to a signed-in person's account", async () => {
  const result = await renderPreferences({
    userId: "user-1",
    initialPreferences: defaultPreferences,
  })
  expect(database.load).not.toHaveBeenCalled()

  act(() => result.current.setLayout("sidebar"))
  await waitFor(() => expect(database.save).toHaveBeenCalledOnce())

  expect(database.save).toHaveBeenCalledWith({
    user_id: "user-1",
    layout: "sidebar",
  })
  await waitFor(() => expect(result.current.preferences.layout).toBe("sidebar"))
  expect(localStorage).toHaveLength(0)
})

it("knows which models a signed-in person has hidden", async () => {
  database.load.mockResolvedValue({
    data: { hidden_models: ["hidden"] },
    error: null,
  })
  const result = await renderPreferences({ userId: "user-1" })

  expect(result.current.isModelHidden("hidden")).toBe(true)
  expect(result.current.isModelHidden("visible")).toBe(false)
})

it("tries a failed load again before reporting it", async () => {
  database.load.mockResolvedValueOnce({
    data: null,
    error: new Error("offline"),
  })
  database.load.mockResolvedValueOnce({
    data: { layout: "sidebar" },
    error: null,
  })
  const result = await renderPreferences({ userId: "user-1" })

  expect(result.current.preferences.layout).toBe("sidebar")
  expect(toast).not.toHaveBeenCalled()
})
