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

const STORAGE_KEY = "user-preferences"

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
})
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})
afterAll(() => storageWindow.close())

function renderPreferences(options: {
  userId?: string
  initialPreferences?: UserPreferences
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  })
  return renderHook(useUserPreferences, {
    wrapper: ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>
        <UserPreferencesProvider {...options}>
          {children}
        </UserPreferencesProvider>
      </QueryClientProvider>
    ),
  }).result
}

it("restores the saved preference and reports a failed save", async () => {
  database.save.mockResolvedValue({ data: null, error: new Error("offline") })
  const result = renderPreferences({
    userId: "user-1",
    initialPreferences: defaultPreferences,
  })

  act(() => result.current.setMemoryEnabled(true))

  await waitFor(() =>
    expect(toast).toHaveBeenCalledWith({
      title: "Failed to save preferences",
      status: "error",
    })
  )
  expect(result.current.preferences).toEqual(defaultPreferences)
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
})

it("still loads preferences when a save fails first", async () => {
  const load = Promise.withResolvers<unknown>()
  database.load.mockReturnValue(load.promise)
  database.save.mockResolvedValue({ data: null, error: new Error("offline") })
  const result = renderPreferences({ userId: "user-1" })

  act(() => result.current.setMemoryEnabled(true))
  await waitFor(() => expect(toast).toHaveBeenCalled())
  load.resolve({ data: { prompt_suggestions: false }, error: null })

  await waitFor(() =>
    expect(result.current.preferences).toEqual({
      ...defaultPreferences,
      promptSuggestions: false,
    })
  )
})

it("ignores a load that finishes after a newer save", async () => {
  const load = Promise.withResolvers<unknown>()
  database.load.mockReturnValue(load.promise)
  database.save.mockResolvedValue({
    data: { memory_enabled: true },
    error: null,
  })
  const result = renderPreferences({ userId: "user-1" })

  act(() => result.current.setMemoryEnabled(true))
  await waitFor(() => expect(result.current.isLoading).toBe(false))
  await act(async () => {
    load.resolve({ data: { memory_enabled: false }, error: null })
    await new Promise((resolve) => setTimeout(resolve, 20))
  })

  expect(result.current.preferences.memoryEnabled).toBe(true)
})

it.each([true, false])(
  "returns to the saved value of %s when two quick changes both fail",
  async (memoryEnabled) => {
    const saved = { ...defaultPreferences, memoryEnabled }
    database.save.mockResolvedValue({ data: null, error: new Error("offline") })
    const result = renderPreferences({
      userId: "user-1",
      initialPreferences: saved,
    })

    act(() => result.current.setMemoryEnabled(!memoryEnabled))
    act(() => result.current.setMemoryEnabled(memoryEnabled))

    await waitFor(() => expect(toast).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(result.current.preferences).toEqual(saved))
  }
)

it("undoes every setting whose save failed", async () => {
  database.save.mockResolvedValue({ data: null, error: new Error("offline") })
  const result = renderPreferences({
    userId: "user-1",
    initialPreferences: defaultPreferences,
  })

  act(() => result.current.setMemoryEnabled(true))
  act(() => result.current.setPromptSuggestions(false))

  await waitFor(() => expect(toast).toHaveBeenCalledTimes(2))
  await waitFor(() =>
    expect(result.current.preferences).toEqual(defaultPreferences)
  )
})

it("keeps a saved change when another one fails", async () => {
  const first = Promise.withResolvers<unknown>()
  database.save
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce({ data: { prompt_suggestions: false }, error: null })
  const result = renderPreferences({
    userId: "user-1",
    initialPreferences: defaultPreferences,
  })

  act(() => result.current.setMemoryEnabled(true))
  act(() => result.current.setPromptSuggestions(false))
  await waitFor(() =>
    expect(result.current.preferences).toMatchObject({
      memoryEnabled: true,
      promptSuggestions: false,
    })
  )
  first.resolve({ data: null, error: new Error("offline") })

  await waitFor(() => expect(toast).toHaveBeenCalledOnce())
  await waitFor(() =>
    expect(result.current.preferences).toEqual({
      ...defaultPreferences,
      promptSuggestions: false,
    })
  )
})

it("stores the last choice even when the first save is slow", async () => {
  let stored = {}
  const store = (row: object) => {
    stored = { ...stored, ...row }
    return { data: stored, error: null }
  }
  const firstArrives = Promise.withResolvers<void>()
  database.save
    .mockImplementationOnce(async (row) => {
      await firstArrives.promise
      return store(row)
    })
    .mockImplementation(async (row) => store(row))
  const result = renderPreferences({
    userId: "user-1",
    initialPreferences: defaultPreferences,
  })

  act(() => result.current.setMemoryEnabled(true))
  act(() => result.current.setMemoryEnabled(false))
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20))
  await act(settle)
  firstArrives.resolve()
  await act(settle)

  expect(database.save).toHaveBeenCalledTimes(2)
  expect(stored).toMatchObject({ memory_enabled: false })
  expect(result.current.preferences.memoryEnabled).toBe(false)
})

it("reports a failed load without showing this browser's guest preferences", async () => {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ ...defaultPreferences, memoryEnabled: true })
  )
  database.load.mockResolvedValue({ data: null, error: new Error("offline") })
  const result = renderPreferences({ userId: "user-1" })

  await waitFor(() =>
    expect(toast).toHaveBeenCalledWith({
      title: "Failed to load preferences",
      status: "error",
    })
  )
  expect(result.current.preferences).toEqual(defaultPreferences)
})

it("keeps both of a guest's quick changes", async () => {
  const result = renderPreferences({})
  await waitFor(() => expect(result.current.isLoading).toBe(false))

  act(() => {
    result.current.setPromptSuggestions(false)
    result.current.setMemoryEnabled(true)
  })

  await waitFor(() =>
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}")).toEqual({
      ...defaultPreferences,
      promptSuggestions: false,
      memoryEnabled: true,
    })
  )
})

it("keeps saving guest preferences in this browser", async () => {
  const result = renderPreferences({})
  await waitFor(() => expect(result.current.isLoading).toBe(false))

  act(() => result.current.setPromptSuggestions(false))

  await waitFor(() =>
    expect(result.current.preferences.promptSuggestions).toBe(false)
  )
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({
    ...defaultPreferences,
    promptSuggestions: false,
  })
  expect(toast).not.toHaveBeenCalled()
})
