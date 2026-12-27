import "@/__tests__/ui-sdk-setup"
import { SourcesList } from "@/app/components/chat/sources-list"
import { fireEvent, render, screen } from "@testing-library/react"
import { expect, it } from "vitest"

const pages = ["one", "two", "three", "four", "five"].map((name) => ({
  url: `https://${name}.example.org/page`,
  title: `Page ${name}`,
}))

// Shared chats show sources on a page without the app's providers.
it("opens without any provider", async () => {
  render(<SourcesList sources={pages.slice(0, 1)} />)
  const button = screen.getByRole("button", { name: /^Sources/ })
  expect(button.getAttribute("aria-expanded")).toBe("false")

  fireEvent.click(button)

  expect(await screen.findByRole("link", { name: "Page one" })).toBeTruthy()
  expect(button.getAttribute("aria-expanded")).toBe("true")
})

it.each([
  [3, "Sources"],
  [5, "Sources+2"],
])("previews at most three of %i sites", (count, label) => {
  render(<SourcesList sources={pages.slice(0, count)} />)
  const button = screen.getByRole("button")
  expect(button.textContent).toBe(label)
  expect(button.querySelectorAll("img")).toHaveLength(3)
})

it("names an untitled page after its site", async () => {
  render(<SourcesList sources={[{ url: "https://www.example.org/a" }]} />)
  fireEvent.click(screen.getByRole("button"))
  expect(await screen.findByRole("link", { name: "example.org" })).toBeTruthy()
})

it("replaces an icon that fails to load", () => {
  render(<SourcesList sources={pages.slice(0, 1)} />)
  const button = screen.getByRole("button")
  const icon = button.querySelector("img")
  if (!icon) throw new Error("Expected a site icon")

  fireEvent.error(icon)

  expect(button.querySelector("img")).toBeNull()
})
