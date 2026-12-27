import { allFeatures, noFeatures } from "@/__tests__/features"
import "@/__tests__/ui-sdk-setup"
import { UserMenu } from "@/app/components/layout/user-menu"
import { UserPreferencesProvider } from "@/lib/user-preference-store/provider"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { JSDOM } from "jsdom"
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

vi.mock("@/app/components/layout/settings/account/account-management", () => ({
  AccountManagement: () => null,
}))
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
  usePathname: () => "/",
  useSearchParams: () => navigation.params,
}))
const account = vi.hoisted(() => ({
  id: "user-123",
  display_name: "Sam",
  premium: false,
  isBillingEnabled: true,
  isTaxAddedAtCheckout: false,
  stripe_customer_id: null as string | null,
}))
vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({
    user: account,
    features: app.features,
    isBillingEnabled: account.isBillingEnabled,
    isTaxAddedAtCheckout: account.isTaxAddedAtCheckout,
  }),
}))
vi.mock("@/lib/model-store/provider", () => ({
  useModelCatalog: () => ({ userKeyStatus: { openrouter: false } }),
}))
vi.mock("@/app/components/layout/feedback/feedback-trigger", () => ({
  FeedbackTrigger: () => null,
}))
vi.mock("@/app/components/layout/app-info/app-info-trigger", () => ({
  AppInfoTrigger: () => null,
}))

const storageWindow = new JSDOM("", { url: "http://localhost" }).window
const agent = createAgent()
const app = { features: allFeatures }

beforeEach(() => {
  vi.stubGlobal("localStorage", storageWindow.localStorage)
  app.features = allFeatures
  account.isBillingEnabled = true
  account.isTaxAddedAtCheckout = false
  navigation.params = new URLSearchParams()
  navigation.replace.mockClear()
  account.stripe_customer_id = null
  account.premium = false
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url === "/api/connectors") return Response.json({ connections: [] })

      return Response.json({
        dailyCount: 4,
        dailyProCount: 0,
        dailyImageCount: 1,
        dailyLimit: 25,
        imageLimit: 3,
        dailyFileUploadCount: 2,
        fileUploadLimit: account.premium ? 50 : 5,
        dailyVoiceCount: 3,
        voiceLimit: 25,
        resetAt: "2026-11-18T00:00:00.000Z",
      })
    })
  )
  localStorage.clear()
})
afterEach(() => vi.unstubAllGlobals())
afterAll(() => storageWindow.close())

function renderProfile() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <UserPreferencesProvider>
        <UserMenu />
      </UserPreferencesProvider>
    </QueryClientProvider>
  )
}

async function openSettings() {
  fireEvent.click(screen.getByRole("button", { name: "Profile" }))
  fireEvent.click(await screen.findByRole("menuitem", { name: "Settings" }))
  return screen.findByRole("dialog", { name: "Settings" })
}

describe("settings", () => {
  it("prefetches connections on Account and shares the pending request with Connections", async () => {
    const status = Promise.withResolvers<Response>()
    vi.mocked(fetch).mockReturnValueOnce(status.promise)
    renderProfile()
    expect(fetch).not.toHaveBeenCalled()

    await openSettings()
    expect(
      screen.getByRole("tab", { name: "Account", selected: true })
    ).toBeTruthy()
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toBe("/api/connectors")

    fireEvent.click(screen.getByRole("tab", { name: "Connections" }))
    expect(screen.getByRole("heading", { name: "Gmail" })).toBeTruthy()

    status.resolve(Response.json({ connections: [] }))
    expect(
      await screen.findByRole("button", { name: "Connect Gmail" })
    ).toBeTruthy()
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("loads confirmed connection status on return from OAuth", async () => {
    navigation.params = new URLSearchParams(
      "settings=connections&connection_success=true"
    )
    vi.mocked(fetch).mockResolvedValueOnce(
      Response.json({
        connections: [
          {
            id: "account-gmail",
            toolkit: "gmail",
            status: "ACTIVE",
            createdAt: "2026-08-12T00:00:00.000Z",
          },
        ],
      })
    )
    renderProfile()

    expect(
      await screen.findByRole("tabpanel", { name: "Connections" })
    ).toBeTruthy()
    expect(
      await screen.findByRole("button", { name: "Disconnect Gmail" })
    ).toBeTruthy()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toBe("/api/connectors")
  })

  it("lists only the connectors this server has set up", async () => {
    app.features = { ...noFeatures, connectors: ["notion"] }
    navigation.params = new URLSearchParams("settings=connections")
    renderProfile()

    expect(
      await screen.findByRole("button", { name: "Connect Notion" })
    ).toBeTruthy()
    expect(screen.queryByRole("heading", { name: "Gmail" })).toBeNull()
  })

  it("leaves out connections and memory when this server has no keys for them", async () => {
    app.features = noFeatures
    navigation.params = new URLSearchParams("settings=connections")
    renderProfile()

    expect(
      await screen.findByRole("tab", { name: "Account", selected: true })
    ).toBeTruthy()
    expect(screen.queryByRole("tab", { name: "Connections" })).toBeNull()
    expect(fetch).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("tab", { name: "Preferences" }))
    expect(
      await screen.findByRole("tabpanel", { name: "Preferences" })
    ).toBeTruthy()
    expect(screen.queryByRole("switch", { name: "Memory" })).toBeNull()
  })

  it("moves through desktop settings with vertical arrow keys", async () => {
    renderProfile()
    await openSettings()
    const accountTab = screen.getByRole("tab", { name: "Account" })
    await waitFor(() => expect(document.activeElement).toBe(accountTab))
    fireEvent.keyDown(accountTab, { key: "ArrowDown" })
    await waitFor(() =>
      expect(screen.getByRole("tabpanel", { name: "Usage" })).toBeTruthy()
    )
    expect(document.activeElement).toBe(
      screen.getByRole("tab", { name: "Usage" })
    )
    expect(screen.getByRole("tablist", { name: "Settings" })).toBeTruthy()
  })

  it("hides the plan when payments aren't set up", async () => {
    account.isBillingEnabled = false
    renderProfile()
    await openSettings()
    expect(screen.getByRole("tabpanel", { name: "Account" })).toBeTruthy()
    expect(screen.queryByText("Current plan")).toBeNull()
    expect(
      screen.queryByRole("link", { name: "Upgrade to Premium" })
    ).toBeNull()
  })

  it.each([
    { isTaxAddedAtCheckout: true, period: "/ month plus tax" },
    { isTaxAddedAtCheckout: false, period: "/ month" },
  ])(
    "shows the price as $period when isTaxAddedAtCheckout=$isTaxAddedAtCheckout",
    async ({ isTaxAddedAtCheckout, period }) => {
      account.isTaxAddedAtCheckout = isTaxAddedAtCheckout
      renderProfile()
      await openSettings()
      expect(screen.getByText("$15")).toBeTruthy()
      expect(screen.getByText(period)).toBeTruthy()
    }
  )

  it("shows an unlinked Premium grant without offering checkout or a portal", async () => {
    account.premium = true
    renderProfile()
    await openSettings()
    expect(screen.getByText("Niro Premium")).toBeTruthy()
    expect(
      screen.queryByRole("link", { name: "Manage subscription" })
    ).toBeNull()
    expect(
      screen.queryByRole("link", { name: "Upgrade to Premium" })
    ).toBeNull()
  })

  it.each([
    {
      premium: false,
      action: "Upgrade to Premium",
      href: "/checkout",
      limit: 5,
    },
    {
      premium: true,
      action: "Manage subscription",
      href: "/portal",
      limit: 50,
    },
  ])(
    "separates billing and usage when premium=$premium",
    async ({ premium, action, href, limit }) => {
      account.stripe_customer_id = premium ? "cus_buyer" : null
      account.premium = premium
      renderProfile()
      await openSettings()
      expect(
        screen.getByRole("link", { name: action }).getAttribute("href")
      ).toBe(href)
      expect(screen.queryByRole("meter")).toBeNull()
      expect(fetch).not.toHaveBeenCalledWith(
        "/api/rate-limits",
        expect.anything()
      )

      const tabs = agent
        .snapshot()
        .find(
          (entry) =>
            entry.component === "tabs" &&
            entry.label === "Settings" &&
            !entry.offPage
        )
      const usageTab = tabs?.items?.find((item) => item.label === "Usage")
      if (!tabs || !usageTab)
        throw new Error("Usage is missing from the settings tabs")
      await act(async () => {
        const result = await agent.act({
          steps: [
            { ref: tabs.ref, action: "setValue", args: [usageTab.value] },
          ],
        })
        expect(result.ok, result.error?.message).toBe(true)
      })
      expect(
        await screen.findByRole("meter", {
          name: "File uploads",
          value: { now: 2, max: limit },
        })
      ).toBeTruthy()
      expect(screen.queryByRole("link", { name: action })).toBeNull()
    }
  )

  it("names each preference and applies its changed value", async () => {
    const profile = renderProfile()
    await openSettings()
    expect(screen.queryByRole("switch", { name: "Memory" })).toBeNull()
    fireEvent.click(screen.getByRole("tab", { name: "Preferences" }))
    const memory = screen.getByRole("switch", { name: "Memory" })
    fireEvent.click(memory)
    expect(await screen.findByRole("button", { name: "Manage" })).toBeTruthy()
    expect(memory.getAttribute("aria-checked")).toBe("true")

    expect(
      screen.queryByRole("switch", { name: "Conversation previews" })
    ).toBeNull()
    for (const name of ["Prompt suggestions", "Tool invocations"]) {
      const preference = screen.getByRole("switch", { name })
      expect(preference.getAttribute("aria-checked")).toBe("true")
      fireEvent.click(preference)
      await waitFor(() =>
        expect(preference.getAttribute("aria-checked")).toBe("false")
      )
    }
    profile.unmount()
    renderProfile()
    await openSettings()
    fireEvent.click(screen.getByRole("tab", { name: "Preferences" }))
    expect(
      screen
        .getByRole("switch", { name: "Memory" })
        .getAttribute("aria-checked")
    ).toBe("true")
    for (const name of ["Prompt suggestions", "Tool invocations"]) {
      expect(
        screen.getByRole("switch", { name }).getAttribute("aria-checked")
      ).toBe("false")
    }
  })

  it("opens the requested section, then closes while navigation is pending", async () => {
    navigation.params = new URLSearchParams("settings=connections&keep=yes")
    renderProfile()
    const connections = await screen.findByRole("tab", {
      name: "Connections",
      selected: true,
    })
    await waitFor(() => expect(document.activeElement).toBe(connections))
    fireEvent.keyDown(connections, { key: "Escape" })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(navigation.replace.mock.calls[0]?.[0]).toBe(
      window.location.pathname + "?keep=yes"
    )
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Profile" })
      )
    )
  })

  it.each([
    ["usage", "Usage"],
    ["general", "Account"],
    ["appearance", "Preferences"],
  ])("opens the %s settings link on %s", async (section, tab) => {
    navigation.params = new URLSearchParams({ settings: section })
    renderProfile()
    expect(
      await screen.findByRole("tab", { name: tab, selected: true })
    ).toBeTruthy()
  })

  it("ignores an unrecognized settings section and still opens Account from the menu", async () => {
    navigation.params = new URLSearchParams("settings=unknown")
    renderProfile()
    expect(screen.queryByRole("dialog")).toBeNull()
    await openSettings()
    expect(
      screen.getByRole("tab", { name: "Account", selected: true })
    ).toBeTruthy()
  })

  it("uses horizontal arrow keys on mobile and names the close action", async () => {
    vi.stubGlobal("innerWidth", 390)
    renderProfile()
    await openSettings()
    const accountTab = await screen.findByRole("tab", { name: "Account" })
    await waitFor(() => expect(document.activeElement).toBe(accountTab))
    fireEvent.keyDown(accountTab, { key: "ArrowRight" })
    expect(await screen.findByRole("tabpanel", { name: "Usage" })).toBeTruthy()
    expect(screen.getByRole("tablist", { name: "Settings" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Close settings" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Profile" })
      )
    )
    await openSettings()
    expect(
      screen.getByRole("tab", { name: "Account", selected: true })
    ).toBeTruthy()
  })
})
