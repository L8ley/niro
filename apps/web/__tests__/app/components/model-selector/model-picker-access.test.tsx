import "@/__tests__/ui-sdk-setup"
import { ModelSelector } from "@/app/components/model-selector/base"
import { TanstackQueryProvider } from "@/lib/tanstack-query/tanstack-query-provider"
import type { ModelConfig } from "@niro/shared/models/types"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { useSyncExternalStore } from "react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const catalog = vi.hoisted(() => ({
  status: "ready" as "loading" | "error" | "ready",
  favoriteModels: new Array<string>(),
  hiddenModels: new Array<string>(),
}))

const models = [
  { id: "free", name: "Free model", accessible: true },
  { id: "other", name: "Other model", accessible: true, vision: true },
  { id: "hidden", name: "Hidden model", accessible: true },
  { id: "locked", name: "Locked model", accessible: false },
].map(
  (model): ModelConfig => ({
    ...model,
    provider: "OpenRouter",
    providerId: "openrouter",
    baseProviderId: "openrouter",
  })
)

vi.mock("@/app/components/layout/settings/settings-dialog", () => ({
  SettingsDialog: () => null,
}))
vi.mock("@/lib/providers", () => ({ PROVIDERS: [] }))
vi.mock("@/lib/model-store/provider", () => ({
  useModelCatalog: () => ({
    models: catalog.status === "ready" ? models : [],
    favoriteModels: catalog.favoriteModels,
    catalogStatus: catalog.status,
    refreshAll: vi.fn(),
  }),
}))
vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ isBillingEnabled: false }),
}))
vi.mock("@/lib/user-preference-store/provider", () => ({
  useUserPreferences: () => ({
    isModelHidden: (id: string) => catalog.hiddenModels.includes(id),
  }),
}))
vi.mock("next/navigation", () => ({
  usePathname: () => window.location.pathname,
  useSearchParams: () =>
    new URLSearchParams(
      useSyncExternalStore(subscribeToUrl, () => window.location.search)
    ),
}))

// Next.js re-renders search param readers after history.replaceState.
const urlListeners = new Set<() => void>()
function subscribeToUrl(onChange: () => void) {
  urlListeners.add(onChange)
  return () => urlListeners.delete(onChange)
}
const replaceState = window.history.replaceState.bind(window.history)

const selectModel = vi.fn()

beforeEach(() => {
  catalog.status = "ready"
  catalog.favoriteModels = []
  catalog.hiddenModels = ["hidden"]
  selectModel.mockReset()
  replaceState(null, "", "/c/example")
  vi.spyOn(window.history, "replaceState").mockImplementation((...change) => {
    replaceState(...change)
    urlListeners.forEach((onChange) => onChange())
  })
})
afterEach(() => vi.restoreAllMocks())

function renderPicker(isUserAuthenticated = true) {
  render(
    <ModelSelector
      selectedModelId="free"
      setSelectedModelId={selectModel}
      isUserAuthenticated={isUserAuthenticated}
    />,
    { wrapper: TanstackQueryProvider }
  )
}

const pickerButton = () =>
  screen.getByRole("combobox", { name: "Select model" })
const pressShortcut = () =>
  fireEvent.keyDown(document.body, { key: "P", metaKey: true, shiftKey: true })

it("asks a signed-out visitor to sign in instead of listing models", async () => {
  renderPicker(false)
  const button = screen.getByRole("button", { name: "Select model" })
  expect(button.textContent).toContain("Free model")
  fireEvent.click(button)
  expect(await screen.findByText("Sign in to start chatting")).toBeTruthy()
  expect(screen.queryByRole("option")).toBeNull()
})

it("opens and closes from the keyboard shortcut", async () => {
  renderPicker()
  pressShortcut()
  expect(await screen.findByRole("listbox")).toBeTruthy()
  pressShortcut()
  await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull())
})

it("lists every visible model with its access and abilities", async () => {
  renderPicker()
  pressShortcut()
  const other = await screen.findByRole("option", { name: "Other model" })
  expect(other.getAttribute("aria-description")).toBe("Included. Vision")
  expect(
    screen
      .getByRole("option", { name: "Locked model Locked" })
      .getAttribute("aria-description")
  ).toMatch(/^Requires Premium or a key\./)
  expect(screen.queryByRole("option", { name: "Hidden model" })).toBeNull()
  expect(screen.queryByText("Favorites")).toBeNull()
})

it("shows favorites first, then the current model, and searches the rest", async () => {
  catalog.favoriteModels = ["other", "hidden"]
  renderPicker()
  pressShortcut()
  await screen.findByRole("listbox")
  const optionNames = () =>
    screen.getAllByRole("option").map((option) => option.ariaLabel)
  expect(optionNames()).toEqual(["Other model", "Free model"])
  expect(screen.getByText("Favorites")).toBeTruthy()
  expect(screen.getByText("More models")).toBeTruthy()

  fireEvent.input(screen.getByRole("combobox", { name: "Search models" }), {
    target: { value: " LOCKED " },
  })
  await waitFor(() => expect(optionNames()).toEqual(["Locked model Locked"]))
})

it("forgets the requested model once its access dialog is closed", async () => {
  replaceState(null, "", "/c/example?requestedModel=locked&x=1")
  renderPicker()
  const dialog = await screen.findByRole("dialog", { name: "Use Locked model" })
  fireEvent.keyDown(dialog, { key: "Escape" })
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  expect(window.location.search).toBe("?x=1")
  expect(selectModel).not.toHaveBeenCalled()
})

it("offers to add a key for the model someone asked for", async () => {
  renderPicker()
  pressShortcut()
  fireEvent.click(
    await screen.findByRole("option", { name: "Locked model Locked" })
  )
  fireEvent.click(await screen.findByRole("button", { name: "Add API key" }))
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  expect(window.location.search).toBe("?settings=apikeys&requestedModel=locked")
})

it.each([
  ["loading", "Loading models..."],
  ["error", "Models unavailable"],
] as const)(
  "says why the list is empty while the catalog is in %s",
  async (status, message) => {
    catalog.status = status
    renderPicker()
    pressShortcut()
    await screen.findByRole("listbox")
    const messages = screen.getAllByText(message)
    expect(messages.some((text) => !pickerButton().contains(text))).toBe(true)
    expect(screen.queryByText("No models found")).toBeNull()
  }
)

it("lists abilities instead of details when they don't fit beside the list", async () => {
  renderPicker()
  vi.spyOn(pickerButton(), "getBoundingClientRect").mockReturnValue(
    new DOMRect(window.innerWidth - 600, 0, 200, 36)
  )
  pressShortcut()
  const other = await screen.findByRole("option", { name: "Other model" })
  expect(other.textContent).toBe("Other modelVision")
  expect(screen.queryByRole("heading")).toBeNull()
})

it("clears stale details and follows the first match when results return", async () => {
  renderPicker()
  pressShortcut()
  await screen.findByRole("heading", { name: "Free model" })
  const search = screen.getByRole("combobox", { name: "Search models" })
  fireEvent.keyDown(search, { key: "ArrowDown" })
  await screen.findByRole("heading", { name: "Other model" })
  fireEvent.input(search, { target: { value: "nothing" } })
  await screen.findByText("No models found")
  expect(screen.queryByRole("heading")).toBeNull()
  fireEvent.input(search, { target: { value: "" } })
  const first = await screen.findByRole("option", { name: "Free model" })
  await screen.findByRole("heading", { name: "Free model" })
  expect(search.getAttribute("aria-activedescendant")).toBe(first.id)
  expect(selectModel).not.toHaveBeenCalled()
})

it("returns focus to the picker after the access dialog", async () => {
  renderPicker()
  pressShortcut()
  fireEvent.click(
    await screen.findByRole("option", { name: "Locked model Locked" })
  )
  const dialog = await screen.findByRole("dialog", { name: "Use Locked model" })
  await waitFor(() =>
    expect(dialog.contains(document.activeElement)).toBe(true)
  )
  fireEvent.keyDown(dialog, { key: "Escape" })
  await waitFor(() => expect(document.activeElement).toBe(pickerButton()))
})

it("keeps the access dialog back while Settings is open", async () => {
  replaceState(null, "", "/c/example?settings=apikeys&requestedModel=locked")
  renderPicker()
  expect(screen.queryByRole("dialog")).toBeNull()
  act(() =>
    window.history.replaceState(null, "", "/c/example?requestedModel=locked")
  )
  expect(
    await screen.findByRole("dialog", { name: "Use Locked model" })
  ).toBeTruthy()
})
