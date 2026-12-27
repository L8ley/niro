import { useKeyShortcut } from "@/lib/hooks/use-key-shortcut"
import { fireEvent, renderHook } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

const isCommandK = (event: KeyboardEvent) => event.key === "k" && event.metaKey

describe("useKeyShortcut", () => {
  it("runs the action in place of the browser default for a matching key", () => {
    const action = vi.fn()
    renderHook(() => useKeyShortcut(isCommandK, action))

    expect(fireEvent.keyDown(document.body, { key: "k" })).toBe(true)
    expect(action).not.toHaveBeenCalled()

    expect(fireEvent.keyDown(document.body, { key: "k", metaKey: true })).toBe(
      false
    )
    expect(action).toHaveBeenCalledOnce()
  })

  it("uses the latest action and stops after unmounting", () => {
    const first = vi.fn()
    const second = vi.fn()
    const { rerender, unmount } = renderHook(
      ({ action }) => useKeyShortcut(isCommandK, action),
      { initialProps: { action: first } }
    )
    rerender({ action: second })
    fireEvent.keyDown(document.body, { key: "k", metaKey: true })
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledOnce()

    unmount()
    fireEvent.keyDown(document.body, { key: "k", metaKey: true })
    expect(second).toHaveBeenCalledOnce()
  })
})
