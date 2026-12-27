import { useEffect } from "react"

export function useKeyShortcut(
  matches: (event: KeyboardEvent) => boolean,
  action: () => void
): void {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!matches(event)) return
      event.preventDefault()
      action()
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [matches, action])
}
