import "@/__tests__/ui-sdk-setup"
import Article from "@/app/share/[chatId]/article"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"

afterEach(cleanup)

it("formats both sides of a shared chat and opens their links in a new tab", async () => {
  render(
    <Article
      date="2026-12-01T00:00:00Z"
      title="Trip ideas"
      subtitle="A conversation in Niro"
      messages={[
        {
          id: 1,
          role: "user",
          content: null,
          parts: [{ type: "text", text: "Somewhere **warm**?" }],
        },
        {
          id: 2,
          role: "assistant",
          content: null,
          parts: [
            {
              type: "text",
              text: "## Lisbon\n\nTake **tram 28**.\n\n[Guide](https://example.org/a)",
            },
          ],
        },
      ]}
    />
  )

  expect(await screen.findByRole("heading", { name: "Lisbon" })).toBeTruthy()
  for (const bold of ["warm", "tram 28"]) {
    expect(screen.getByText(bold)).toBeTruthy()
  }
  const guide = screen
    .getAllByRole<HTMLAnchorElement>("link")
    .find((link) => link.href === "https://example.org/a")
  expect(guide?.target).toBe("_blank")
})

it("opens a reply's sources without the app's providers", async () => {
  render(
    <Article
      date="2026-12-01T00:00:00Z"
      title="Trip ideas"
      subtitle="A conversation in Niro"
      messages={[
        {
          id: 1,
          role: "assistant",
          content: null,
          parts: [
            { type: "text", text: "Try Lisbon" },
            {
              type: "source-url",
              sourceId: "guide",
              url: "https://example.org/lisbon",
              title: "Lisbon guide",
            },
          ],
        },
      ]}
    />
  )
  expect(screen.queryByRole("link", { name: "Lisbon guide" })).toBeNull()

  fireEvent.click(screen.getByRole("button", { name: /^Sources/ }))

  expect(await screen.findByRole("link", { name: "Lisbon guide" })).toBeTruthy()
})
