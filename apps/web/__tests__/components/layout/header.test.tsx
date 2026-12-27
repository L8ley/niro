import { allFeatures } from "@/__tests__/features"
import "@/__tests__/ui-sdk-setup"
import { Header } from "@/app/components/layout/header"
import { SidebarProvider } from "@/components/ui/sidebar"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createEvent, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/app/components/layout/settings/apikeys/byok-section", () => ({
  ByokSection: () => null,
}))
vi.mock("@/app/components/layout/settings/models/models-settings", () => ({
  ModelsSettings: () => null,
}))

const app = vi.hoisted(() => ({
  pathname: "/c/one",
  isBillingEnabled: true,
  push: vi.fn(),
  user: null as { id: string; display_name: string; premium: boolean } | null,
}))
vi.mock("next/navigation", () => ({
  usePathname: () => app.pathname,
  useRouter: () => ({ push: app.push, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({
    user: app.user,
    features: allFeatures,
    isBillingEnabled: app.isBillingEnabled,
  }),
}))
vi.mock("@/lib/projects/use-projects", () => ({
  useProjects: () => ({ data: [], isLoading: false }),
}))
vi.mock("@/lib/chat-store/active-chat/provider", () => ({
  useActiveChat: () => ({ chatId: "one" }),
}))
vi.mock("@/lib/chat-store/chats/provider", () => ({
  useChats: () => ({
    chats: [
      {
        id: "one",
        title: "Budget",
        public: false,
        project_id: null,
        hasMessages: true,
      },
    ],
    history: [],
    isLoading: false,
    refresh: vi.fn(),
    updateTitle: vi.fn(),
    deleteChat: vi.fn(),
  }),
}))

const initialUrl = window.location.href

beforeEach(() => {
  app.pathname = "/c/one"
  app.push.mockReset()
  app.user = { id: "user", display_name: "Sam", premium: false }
  app.isBillingEnabled = true
  window.history.replaceState(null, "", "/c/one?keep=yes")
})
afterEach(() => {
  vi.unstubAllGlobals()
  window.history.replaceState(null, "", initialUrl)
})

function renderHeader({ hasSidebar = false } = {}) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <SidebarProvider>
        <Header hasSidebar={hasSidebar} />
      </SidebarProvider>
    </QueryClientProvider>
  )
}

const button = (name: string) => screen.queryByRole("button", { name })

describe("Header", () => {
  it("gives a signed-in person their chat actions and a way home", () => {
    renderHeader()
    for (const name of ["Niro", "New Chat"]) {
      expect(screen.getByRole("link", { name }).getAttribute("href")).toBe("/")
    }
    for (const name of [
      "Share chat",
      "Search history",
      "Toggle theme",
      "Profile",
    ]) {
      expect(button(name), name).toBeTruthy()
    }
    expect(button("Sign in")).toBeNull()
    expect(button("Toggle sidebar")).toBeNull()
  })

  it("gives a guest only the theme, About and Sign in", () => {
    app.user = null
    renderHeader()
    for (const name of ["Toggle theme", "About Niro", "Sign in"]) {
      expect(button(name), name).toBeTruthy()
    }
    for (const name of ["Share chat", "Search history", "Premium", "Profile"]) {
      expect(button(name), name).toBeNull()
    }
    expect(screen.queryByRole("link", { name: "New Chat" })).toBeNull()
  })

  it("leaves search to the sidebar and adds its button only on phones", () => {
    const desktop = renderHeader({ hasSidebar: true })
    expect(button("Search history")).toBeNull()
    expect(button("Toggle sidebar")).toBeNull()
    desktop.unmount()

    vi.stubGlobal("innerWidth", 390)
    renderHeader({ hasSidebar: true })
    expect(button("Toggle sidebar")).toBeTruthy()
  })

  it("starts a new chat with Command+Shift+U, even where the button is hidden", () => {
    app.pathname = "/"
    renderHeader()
    expect(screen.queryByRole("link", { name: "New Chat" })).toBeNull()

    fireEvent.keyDown(document.body, { key: "U", shiftKey: true })
    expect(app.push).not.toHaveBeenCalled()

    const shortcut = createEvent.keyDown(document.body, {
      key: "u",
      metaKey: true,
      shiftKey: true,
    })
    fireEvent(document.body, shortcut)
    expect(app.push).toHaveBeenCalledExactlyOnceWith("/")
    expect(shortcut.defaultPrevented).toBe(true)
  })

  it("opens the plan from Premium without leaving the chat", () => {
    renderHeader()
    fireEvent.click(screen.getByRole("button", { name: "Premium" }))
    expect(window.location.pathname + window.location.search).toBe(
      "/c/one?keep=yes&settings=account"
    )
  })

  it("hides Premium from subscribers and when payments aren't set up", () => {
    app.user = { id: "user", display_name: "Sam", premium: true }
    const subscriber = renderHeader()
    expect(button("Premium")).toBeNull()
    subscriber.unmount()

    app.user = { id: "user", display_name: "Sam", premium: false }
    app.isBillingEnabled = false
    renderHeader()
    expect(button("Premium")).toBeNull()
  })
})
