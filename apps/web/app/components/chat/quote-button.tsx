import { Button } from "@/components/ui/button"
import { useClickOutside } from "@/lib/hooks/use-click-outside"
import { Quote } from "lucide-react"
import { useLayoutEffect, useRef, useState, type RefObject } from "react"

const DISTANCE_ABOVE_POINTER_PX = 60

type QuoteButtonProps = {
  mousePosition: { x: number; y: number }
  onQuote: () => void
  messageContainerRef: RefObject<HTMLElement | null>
  onDismiss: () => void
}

export function QuoteButton({
  mousePosition,
  onQuote,
  messageContainerRef,
  onDismiss,
}: QuoteButtonProps): React.JSX.Element {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [offset, setOffset] = useState<{ top: number; left: number }>()

  useClickOutside(buttonRef, onDismiss)

  // Measured once per pointer position, so scrolling later can't shift it.
  useLayoutEffect(() => {
    const container = messageContainerRef.current?.getBoundingClientRect()
    if (!container) return
    setOffset({
      top: mousePosition.y - container.top - DISTANCE_ABOVE_POINTER_PX,
      left: mousePosition.x - container.left,
    })
  }, [mousePosition, messageContainerRef])

  return (
    <Button
      ref={buttonRef}
      size="icon"
      aria-label="Ask follow up"
      className="absolute z-10 size-10 -translate-x-1/2 rounded-full"
      style={offset}
      onClick={onQuote}
    >
      <Quote aria-hidden className="size-4" />
    </Button>
  )
}
