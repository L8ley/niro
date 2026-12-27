import { allFeatures } from "@/__tests__/features"
import "@/__tests__/ui-sdk-setup"
import { UserMenu } from "@/app/components/layout/user-menu"
import { MotionConfigProvider } from "@/components/motion-config-provider"
import { Toaster } from "@/components/ui/toast"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { toast } from "@ui-sdk/react/toast"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("@/app/components/layout/settings/apikeys/byok-section", () => ({
  ByokSection: () => null,
}))
vi.mock("@/app/components/layout/settings/models/models-settings", () => ({
  ModelsSettings: () => null,
}))

const navigation = vi.hoisted(() => ({
  params: new URLSearchParams(),
  replace: vi.fn(),
}))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => navigation.params,
}))
const account = vi.hoisted(() => ({
  id: "user",
  display_name: "Sam Rivers",
  email: "sam@example.test",
  premium: false,
}))
vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ user: account, features: allFeatures }),
}))
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }))

const initialUrl = window.location.href

beforeEach(() => {
  account.premium = false
  navigation.params = new URLSearchParams()
  navigation.replace.mockReset()
  window.history.replaceState(null, "", "/c/one?keep=yes")
})
afterEach(() => {
  act(() => toast.dismiss())
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  window.history.replaceState(null, "", initialUrl)
})

function menuTree() {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <MotionConfigProvider>
        <Toaster />
        <UserMenu />
      </MotionConfigProvider>
    </QueryClientProvider>
  )
}

function renderMenu() {
  return render(menuTree())
}

async function openMenu() {
  fireEvent.click(screen.getByRole("button", { name: "Profile" }))
  return within(await screen.findByRole("menu"))
}

it("shows whose account it is and marks Premium", async () => {
  const free = renderMenu()
  expect(screen.queryByTitle("Premium")).toBeNull()
  const menu = await openMenu()
  expect(menu.getByText("Sam Rivers")).toBeTruthy()
  expect(menu.getByText("sam@example.test")).toBeTruthy()
  free.unmount()

  account.premium = true
  renderMenu()
  expect(screen.getByTitle("Premium")).toBeTruthy()
})

it.each([
  ["Plan and billing", "account"],
  ["Appearance", "preferences"],
])("takes %s to the %s settings of the same page", async (item, tab) => {
  renderMenu()
  const menu = await openMenu()
  fireEvent.click(menu.getByRole("menuitem", { name: item }))
  await waitFor(() =>
    expect(window.location.pathname + window.location.search).toBe(
      `/c/one?keep=yes&settings=${tab}`
    )
  )
})

it.each([
  ["desktop", 1280],
  ["phone", 390],
])("opens Feedback and About over the page on a %s", async (_, width) => {
  vi.stubGlobal("innerWidth", width)
  const feedback = renderMenu()
  fireEvent.click(
    (await openMenu()).getByRole("menuitem", { name: "Feedback" })
  )
  const message = await screen.findByRole("textbox", {
    name: "Feedback message",
  })
  expect(screen.getByRole("dialog", { name: "Feedback" })).toBeTruthy()
  await waitFor(() => expect(document.activeElement).toBe(message))
  feedback.unmount()

  renderMenu()
  fireEvent.click(
    (await openMenu()).getByRole("menuitem", { name: "About Niro" })
  )
  expect(await screen.findByRole("dialog", { name: /Niro/ })).toBeTruthy()
})

it("doesn't offer the name and email as something to choose", async () => {
  renderMenu()
  const menu = await openMenu()
  expect(menu.queryByRole("menuitem", { name: /Sam Rivers/ })).toBeNull()
  expect(menu.getAllByRole("separator")).toHaveLength(1)
})

it.each([
  ["Feedback", 1280],
  ["Feedback", 390],
  ["About Niro", 1280],
  ["About Niro", 390],
])(
  "closes the menu for %s at %i px and returns to Profile after Escape",
  async (item, width) => {
    vi.stubGlobal("innerWidth", width)
    // Browsers refuse to focus what a closed menu hides. jsdom doesn't.
    const focus = HTMLElement.prototype.focus
    vi.spyOn(HTMLElement.prototype, "focus").mockImplementation(function (
      this: HTMLElement,
      options
    ) {
      if (!this.closest("[hidden]")) focus.call(this, options)
    })
    renderMenu()
    fireEvent.click((await openMenu()).getByRole("menuitem", { name: item }))
    const dialog = await screen.findByRole("dialog")
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())

    await waitFor(() =>
      expect(dialog.contains(document.activeElement)).toBe(true)
    )
    fireEvent.keyDown(document.activeElement ?? dialog, { key: "Escape" })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(screen.queryByRole("menu")).toBeNull()
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Profile" })
      )
    )
  }
)

it("confirms a payment once and cleans up the address", async () => {
  navigation.params = new URLSearchParams("checkout=success&keep=yes")
  const view = renderMenu()
  expect(
    await screen.findByText(
      "Payment received. Premium access will appear shortly."
    )
  ).toBeTruthy()
  expect(navigation.replace).toHaveBeenCalledExactlyOnceWith("/c/one?keep=yes")
  view.unmount()

  navigation.params = new URLSearchParams("checkout=success")
  navigation.replace.mockReset()
  renderMenu()
  await waitFor(() =>
    expect(navigation.replace).toHaveBeenCalledExactlyOnceWith("/c/one")
  )
})

function notices() {
  return screen.queryAllByRole("listitem").map((item) => item.textContent)
}

it("says Premium is on when the payment is already confirmed", async () => {
  account.premium = true
  navigation.params = new URLSearchParams("checkout=success")
  renderMenu()
  await waitFor(() =>
    expect(notices()).toEqual(["Payment received. Premium is on."])
  )
})

it("updates the payment message when Premium turns on", async () => {
  navigation.params = new URLSearchParams("checkout=success")
  const view = renderMenu()
  await waitFor(() =>
    expect(notices()).toEqual([
      "Payment received. Premium access will appear shortly.",
    ])
  )

  navigation.params = new URLSearchParams()
  view.rerender(menuTree())
  account.premium = true
  view.rerender(menuTree())
  await waitFor(() =>
    expect(notices()).toEqual(["Payment received. Premium is on."])
  )
})

it("shows no payment message when Premium turns on without a checkout", async () => {
  const view = renderMenu()
  account.premium = true
  view.rerender(menuTree())
  expect(await screen.findByTitle("Premium")).toBeTruthy()
  expect(notices()).toEqual([])
})
