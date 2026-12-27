import { useSyncExternalStore } from "react"

function subscribeToResize(onResize: () => void): () => void {
  window.addEventListener("resize", onResize)
  return () => window.removeEventListener("resize", onResize)
}

export function useBreakpoint(breakpoint: number): boolean {
  return useSyncExternalStore(
    subscribeToResize,
    () => window.innerWidth < breakpoint,
    () => false
  )
}
