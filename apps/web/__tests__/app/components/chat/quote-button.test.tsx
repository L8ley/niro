import "@/__tests__/ui-sdk-setup"
import { QuoteButton } from "@/app/components/chat/quote-button"
import { fireEvent, render, screen } from "@testing-library/react"
import { useRef } from "react"
import { describe, expect, it, vi } from "vitest"

const onQuote = vi.fn()
const onDismiss = vi.fn()

function Message({ isSelected }: { isSelected: boolean }) {
  const container = useRef<HTMLDivElement>(null)
  return (
    <div ref={container} data-testid="message">
      Selected text
      {isSelected && (
        <QuoteButton
          mousePosition={{ x: 250, y: 300 }}
          onQuote={onQuote}
          messageContainerRef={container}
          onDismiss={onDismiss}
        />
      )}
    </div>
  )
}

function selectText() {
  const { rerender } = render(<Message isSelected={false} />)
  screen.getByTestId("message").getBoundingClientRect = () =>
    new DOMRect(50, 100, 600, 400)
  rerender(<Message isSelected />)
  return screen.getByRole("button", { name: "Ask follow up" })
}

describe("QuoteButton", () => {
  it("quotes on click and dismisses on a press outside", () => {
    const button = selectText()
    fireEvent.mouseDown(button)
    fireEvent.click(button)
    expect(onQuote).toHaveBeenCalledOnce()
    expect(onDismiss).not.toHaveBeenCalled()

    fireEvent.mouseDown(document.body)
    expect(onDismiss).toHaveBeenCalledOnce()
  })

  it("sits 60 px above the pointer, relative to the message", () => {
    const positioned = selectText().closest<HTMLElement>("[style]")
    expect(positioned?.style.top).toBe("140px")
    expect(positioned?.style.left).toBe("200px")
  })
})
