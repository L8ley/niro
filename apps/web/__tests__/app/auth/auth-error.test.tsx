import AuthErrorPage from "@/app/auth/error/page"
import { SUPPORT_EMAIL } from "@/lib/config"
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

const navigation = vi.hoisted(() => ({ params: new URLSearchParams() }))
vi.mock("next/navigation", () => ({
  useSearchParams: () => navigation.params,
}))

afterEach(cleanup)

it("shows a known reason and offers ways out", () => {
  navigation.params = new URLSearchParams({
    code: "missing_code",
  })
  render(<AuthErrorPage />)

  expect(screen.getByText(/sign-in code is missing/i)).toBeTruthy()
  expect(
    screen.getByRole("link", { name: "Try Again" }).getAttribute("href")
  ).toBe("/auth")
  expect(
    screen.getByRole("link", { name: /Back to chat/i }).getAttribute("href")
  ).toBe("/")
  expect(
    screen.getByRole("link", { name: SUPPORT_EMAIL }).getAttribute("href")
  ).toBe(`mailto:${SUPPORT_EMAIL}`)
})

it("still says something went wrong when the link has no reason", () => {
  navigation.params = new URLSearchParams()
  render(<AuthErrorPage />)
  expect(screen.getByText(/went wrong/)).toBeTruthy()
})

it.each(["unknown", "constructor", "toString"])(
  "ignores supplied error text and the code %s",
  (code) => {
    navigation.params = new URLSearchParams({
      code,
      message: "Untrusted instructions",
    })
    render(<AuthErrorPage />)

    expect(screen.queryByText("Untrusted instructions")).toBeNull()
    expect(screen.getByText(/went wrong/)).toBeTruthy()
  }
)

it("explains a failed connection", () => {
  navigation.params = new URLSearchParams({ code: "connection_failed" })
  render(<AuthErrorPage />)
  expect(screen.getByText(/connect/i)).toBeTruthy()
})
