import { useClickOutside } from "@/lib/hooks/use-click-outside"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useRef } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

function Panel({ onPressOutside }: { onPressOutside: () => void }) {
  const panel = useRef<HTMLDivElement>(null)
  useClickOutside(panel, onPressOutside)
  return (
    <div ref={panel}>
      <button type="button">Inside</button>
    </div>
  )
}

afterEach(cleanup)

describe("useClickOutside", () => {
  it.each([
    { input: "mouse", press: fireEvent.mouseDown },
    { input: "touch", press: fireEvent.touchStart },
  ])("reports a $input press only when it lands outside", ({ press }) => {
    const onPressOutside = vi.fn()
    const { unmount } = render(<Panel onPressOutside={onPressOutside} />)

    press(screen.getByRole("button", { name: "Inside" }))
    expect(onPressOutside).not.toHaveBeenCalled()

    press(document.body)
    expect(onPressOutside).toHaveBeenCalledOnce()

    unmount()
    press(document.body)
    expect(onPressOutside).toHaveBeenCalledOnce()
  })
})
