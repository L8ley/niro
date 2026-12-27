import "@/__tests__/ui-sdk-setup"
import { UserProfile } from "@/app/components/layout/settings/account/user-profile"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

type Profile = {
  display_name: string | null
  email: string
  profile_image: string | null
}

const session = vi.hoisted((): { user: Profile | null } => ({ user: null }))

vi.mock("@/lib/user-store/provider", () => ({ useUser: () => session }))

describe("UserProfile", () => {
  it("shows the name, email and initial while the photo loads", () => {
    session.user = {
      display_name: "Ada Lovelace",
      email: "ada@example.com",
      profile_image: "https://example.com/ada.jpg",
    }
    render(<UserProfile />)
    expect(screen.getByRole("heading", { name: "Profile" })).toBeTruthy()
    expect(screen.getByText("Ada Lovelace")).toBeTruthy()
    expect(screen.getByText("ada@example.com")).toBeTruthy()
    expect(screen.getByText("A")).toBeTruthy()
  })

  it("shows a placeholder for a person without a photo", () => {
    session.user = {
      display_name: "Ada Lovelace",
      email: "ada@example.com",
      profile_image: null,
    }
    const { container } = render(<UserProfile />)
    expect(container.querySelector("svg")).toBeTruthy()
    expect(screen.queryByText("A")).toBeNull()
  })

  it("renders nothing when signed out", () => {
    session.user = null
    expect(render(<UserProfile />).container.innerHTML).toBe("")
  })
})
