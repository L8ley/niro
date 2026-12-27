import { useEffect, type RefObject } from "react"

export function useClickOutside(
  ref: RefObject<HTMLElement | null>,
  onPressOutside: (event: MouseEvent | TouchEvent) => void
): void {
  useEffect(() => {
    function handlePress(event: MouseEvent | TouchEvent) {
      if (!ref.current || event.composedPath().includes(ref.current)) return
      onPressOutside(event)
    }

    document.addEventListener("mousedown", handlePress)
    document.addEventListener("touchstart", handlePress, { passive: true })
    return () => {
      document.removeEventListener("mousedown", handlePress)
      document.removeEventListener("touchstart", handlePress)
    }
  }, [ref, onPressOutside])
}
