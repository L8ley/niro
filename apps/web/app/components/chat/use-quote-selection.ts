import { useCallback, useEffect, useState, type RefObject } from "react"

const MIN_QUOTE_LENGTH = 3

type QuoteSelection = {
  text: string
  position: { x: number; y: number }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function readSelectionWithin(
  container: HTMLElement | null,
  pointer: { clientX: number; clientY: number }
): QuoteSelection | null {
  const selection = window.getSelection()
  if (!container || !selection || selection.rangeCount === 0) return null

  const range = selection.getRangeAt(0)
  const text = selection.toString().trim()
  if (
    text.length < MIN_QUOTE_LENGTH ||
    !container.contains(range.commonAncestorContainer)
  ) {
    return null
  }

  const { left, right, top, bottom } = range.getBoundingClientRect()
  return {
    text,
    position: {
      x: clamp(pointer.clientX, left, right),
      y: clamp(pointer.clientY, top, bottom),
    },
  }
}

export function useQuoteSelection(
  containerRef: RefObject<HTMLElement | null>,
  isEnabled: boolean
): { selection: QuoteSelection | null; clearSelection: () => void } {
  const [selection, setSelection] = useState<QuoteSelection | null>(null)

  useEffect(() => {
    if (!isEnabled) return
    // The press that starts a new selection clears the old one, so one that is
    // still here means the quote button itself was pressed.
    const handleMouseUp = (event: MouseEvent) =>
      setSelection(
        (current) => current ?? readSelectionWithin(containerRef.current, event)
      )
    document.addEventListener("mouseup", handleMouseUp)
    return () => document.removeEventListener("mouseup", handleMouseUp)
  }, [containerRef, isEnabled])

  const clearSelection = useCallback(() => {
    window.getSelection()?.removeAllRanges()
    setSelection(null)
  }, [])

  return { selection, clearSelection }
}
