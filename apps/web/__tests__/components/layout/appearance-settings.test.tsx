import "@/__tests__/ui-sdk-setup"
import { AppearanceSettings } from "@/app/components/layout/settings/appearance/appearance-settings"
import { UserPreferencesProvider } from "@/lib/user-preference-store/provider"
import {
  defaultPreferences,
  type LayoutType,
} from "@/lib/user-preference-store/utils"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { JSDOM } from "jsdom"
import { ThemeProvider } from "next-themes"
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest"

const userId = "settings-user"
const upsert = vi.fn((row: { user_id: string; layout: LayoutType }) => ({
  select: () => ({ single: async () => ({ data: row, error: null }) }),
}))

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ from: () => ({ upsert }) }),
}))

const storageWindow = new JSDOM("", { url: "http://localhost" }).window

beforeEach(() => {
  vi.stubGlobal("localStorage", storageWindow.localStorage)
  localStorage.clear()
})
afterEach(() => vi.unstubAllGlobals())
afterAll(() => storageWindow.close())

function renderAppearance() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <UserPreferencesProvider
        userId={userId}
        initialPreferences={defaultPreferences}
      >
        <ThemeProvider>
          <AppearanceSettings />
        </ThemeProvider>
      </UserPreferencesProvider>
    </QueryClientProvider>
  )
}

it("restores the selected theme after reopening", async () => {
  const view = renderAppearance()
  const currentTheme = screen.getByRole("radio", {
    name: "System",
    checked: true,
  })
  currentTheme.focus()
  fireEvent.keyDown(currentTheme, { key: "ArrowRight" })
  await waitFor(() =>
    expect(screen.getByRole("radio", { name: "Light", checked: true })).toBe(
      document.activeElement
    )
  )
  expect(localStorage.getItem("theme")).toBe("light")
  view.unmount()
  renderAppearance()
  expect(
    screen.getByRole("radio", { name: "Light", checked: true })
  ).toBeTruthy()
})

it("saves the signed-in user's keyboard layout selection", async () => {
  renderAppearance()
  const layout = within(screen.getByRole("radiogroup", { name: "Layout" }))
  const fullscreen = layout.getByRole("radio", {
    name: "Fullscreen",
    checked: true,
  })
  fullscreen.focus()
  fireEvent.keyDown(fullscreen, { key: "ArrowLeft" })
  await waitFor(() =>
    expect(layout.getByRole("radio", { name: "Sidebar", checked: true })).toBe(
      document.activeElement
    )
  )
  expect(upsert).toHaveBeenCalledWith(
    { user_id: userId, layout: "sidebar" },
    { onConflict: "user_id" }
  )
})
