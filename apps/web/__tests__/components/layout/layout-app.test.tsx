import { LayoutApp } from "@/app/components/layout/layout-app"
import { cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

const preferences = vi.hoisted(() => ({ layout: "sidebar" }))

vi.mock("@/lib/user-preference-store/provider", () => ({
  useUserPreferences: () => ({ preferences }),
}))
vi.mock("@/app/components/layout/sidebar/app-sidebar", () => ({
  AppSidebar: () => <nav aria-label="Chats" />,
}))
vi.mock("@/app/components/layout/header", () => ({
  Header: ({ hasSidebar }: { hasSidebar: boolean }) => (
    <header>
      {hasSidebar ? "Header beside sidebar" : "Full-width header"}
    </header>
  ),
}))

afterEach(cleanup)

describe("LayoutApp", () => {
  it("shows the sidebar beside the page in the sidebar layout", () => {
    preferences.layout = "sidebar"
    render(<LayoutApp>Conversation</LayoutApp>)
    const main = within(screen.getByRole("main"))
    expect(screen.getByRole("navigation", { name: "Chats" })).toBeTruthy()
    expect(main.getByText("Conversation")).toBeTruthy()
    expect(main.getByText("Header beside sidebar")).toBeTruthy()
  })

  it("leaves the sidebar out of the fullscreen layout", () => {
    preferences.layout = "fullscreen"
    render(<LayoutApp>Conversation</LayoutApp>)
    expect(screen.queryByRole("navigation")).toBeNull()
    expect(screen.getByText("Full-width header")).toBeTruthy()
    expect(screen.getByRole("main").textContent).toContain("Conversation")
  })
})
