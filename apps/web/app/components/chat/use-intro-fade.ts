import { useReducedMotion } from "motion/react"

export function useIntroFade(durationSeconds?: number) {
  const shouldReduceMotion = useReducedMotion()
  return {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
    transition: { duration: shouldReduceMotion ? 0 : durationSeconds },
  }
}
