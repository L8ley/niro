import "@/__tests__/ui-sdk-setup"
import { Markdown } from "@/components/common/markdown"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("response cursor", () => {
  it("pulses only after a pause and stops as soon as the next text arrives", () => {
    vi.useFakeTimers()
    const { container, rerender } = render(
      <Markdown isStreaming>Near</Markdown>
    )
    const cursor = () =>
      container
        .querySelector("[data-stream-cursor]")
        ?.getAttribute("data-stream-cursor")

    expect(cursor()).toBe("steady")
    act(() => vi.advanceTimersByTime(300))
    rerender(<Markdown isStreaming>Near the</Markdown>)
    act(() => vi.advanceTimersByTime(349))
    expect(cursor()).toBe("steady")
    act(() => vi.advanceTimersByTime(1))
    expect(cursor()).toBe("paused")
    rerender(<Markdown isStreaming>Near the horizon</Markdown>)
    expect(cursor()).toBe("steady")
    rerender(<Markdown>Near the horizon</Markdown>)
    act(() => vi.advanceTimersByTime(1000))
    expect(cursor()).toBeUndefined()
  })

  it("removes the cursor when a paused response ends", () => {
    vi.useFakeTimers()
    const { container, rerender } = render(
      <Markdown isStreaming>Done</Markdown>
    )
    act(() => vi.advanceTimersByTime(1000))
    expect(
      container.querySelector('[data-stream-cursor="paused"]')
    ).toBeTruthy()
    rerender(<Markdown>Done</Markdown>)
    expect(container.querySelector("[data-stream-cursor]")).toBeNull()
    expect(screen.getByText("Done")).toBeTruthy()
  })
})

describe("links", () => {
  it.each([
    [
      "its own text",
      "[the 2024 report](https://www.example.org/a)",
      "the 2024 report",
    ],
    [
      "the site's name for a bare address",
      "https://www.example.org/a",
      "example.org",
    ],
    ["the last part of a relative address", "[](/docs/setup)", "setup"],
  ])("show %s", (_name, markdown, label) => {
    render(<Markdown>{markdown}</Markdown>)
    expect(screen.getByRole("link").textContent).toBe(label)
  })

  it("tell the icon service the site but not the page", () => {
    const { container } = render(
      <Markdown>{"[notes](https://www.example.org/private?key=1)"}</Markdown>
    )
    const icon = decodeURIComponent(container.querySelector("img")?.src ?? "")
    expect(icon).toContain("domain=example.org")
    expect(icon).not.toContain("private")
  })

  it("stay plain text until their address has arrived", () => {
    render(<Markdown isStreaming>{"See [the guide](https://exam"}</Markdown>)
    expect(screen.queryByRole("link")).toBeNull()
    expect(screen.getByText(/See the guide/)).toBeTruthy()
  })
})

describe("copying code", () => {
  const stubClipboard = (writeText: () => Promise<void>) =>
    vi.stubGlobal(
      "navigator",
      Object.create(navigator, { clipboard: { value: { writeText } } })
    )

  it.each([
    ["Copied", vi.fn().mockResolvedValue(undefined)],
    ["Couldn't copy", vi.fn().mockRejectedValue(new Error("Blocked"))],
  ])("answers with %s", async (answer, writeText) => {
    stubClipboard(writeText)
    render(<Markdown>{"```ts\nconst a = 1\n```"}</Markdown>)

    const button = await screen.findByRole("button", { name: "Copy Code" })
    expect(button.textContent).toBe("Copy")
    await act(async () => fireEvent.click(button))

    expect(writeText).toHaveBeenCalledExactlyOnceWith("const a = 1\n")
    expect(button.textContent).toBe(answer)
    if (answer === "Copied") {
      expect(screen.getByRole("status").textContent).toBe(answer)
    }
  })
})

it.each([
  "![Chart](https://images.example.org/private/chart.png)",
  '<img src="https://images.example.org/private/chart.png" alt="Chart">',
  "![Chart](//images.example.org/private/chart.png)",
  '<img src="//images.example.org/private/chart.png" alt="Chart">',
])("requires a click before contacting an image host for %s", (source) => {
  const { container } = render(<Markdown isStreaming>{source}</Markdown>)
  expect(container.querySelector("img")).toBeNull()
  const link = screen.getByRole<HTMLAnchorElement>("link", {
    name: /images\.example\.org/,
  })
  expect(link.href).toBe("https://images.example.org/private/chart.png")
  expect(link.rel).toContain("noreferrer")
})

it("never turns a non-web image address into an active link", () => {
  const { container } = render(
    <Markdown>{"![Chart](javascript:alert)"}</Markdown>
  )
  expect(container.querySelector("img, a")).toBeNull()
})

it("keeps type parameters after a reply renders first", () => {
  render(
    <>
      <Markdown>{"Earlier reply"}</Markdown>
      <Markdown isUserMessage>{"Array<string>"}</Markdown>
    </>
  )
  expect(screen.getByText("Array<string>")).toBeTruthy()
})

it.each([
  "[![Photo](https://images.example.org/x.png)](https://landing.example.org/page)",
  "[**![Photo](https://images.example.org/x.png)**](https://landing.example.org/page)",
])("shows the destination of %s without fetching an image", (source) => {
  const { container } = render(<Markdown>{source}</Markdown>)
  const link = screen.getByRole("link", { name: "landing.example.org" })
  expect(link.getAttribute("href")).toBe("https://landing.example.org/page")
  expect(container.querySelector("img, a a")).toBeNull()
})
