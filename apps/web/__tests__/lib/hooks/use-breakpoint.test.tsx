import { useBreakpoint } from "@/lib/hooks/use-breakpoint"
import { act, renderHook } from "@testing-library/react"
import { renderToString } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mediaListeners = new Set<() => void>()

function setViewportWidth(width: number) {
  vi.stubGlobal("innerWidth", width)
  window.dispatchEvent(new Event("resize"))
  mediaListeners.forEach((listener) => listener())
}

beforeEach(() => {
  mediaListeners.clear()
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    get matches() {
      const maxWidth = Number(/max-width:\s*([\d.]+)px/.exec(query)?.[1])
      return window.innerWidth <= maxWidth
    },
    addEventListener: (_type: string, listener: () => void) =>
      mediaListeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) =>
      mediaListeners.delete(listener),
  }))
})
afterEach(() => vi.unstubAllGlobals())

describe("useBreakpoint", () => {
  it.each([
    { width: 767, isBelow: true },
    { width: 768, isBelow: false },
  ])("is $isBelow at $width px for a 768 px breakpoint", (testCase) => {
    setViewportWidth(testCase.width)
    const { result } = renderHook(() => useBreakpoint(768))
    expect(result.current).toBe(testCase.isBelow)
  })

  it("follows the viewport and a changed breakpoint", () => {
    setViewportWidth(1024)
    const { result, rerender } = renderHook(
      ({ breakpoint }) => useBreakpoint(breakpoint),
      { initialProps: { breakpoint: 768 } }
    )
    expect(result.current).toBe(false)

    act(() => setViewportWidth(500))
    expect(result.current).toBe(true)

    rerender({ breakpoint: 400 })
    expect(result.current).toBe(false)
  })

  it("renders the wide layout on the server", () => {
    setViewportWidth(390)
    function Layout() {
      return useBreakpoint(768) ? "narrow" : "wide"
    }
    expect(renderToString(<Layout />)).toBe("wide")
  })
})
