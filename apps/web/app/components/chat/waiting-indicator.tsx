import { useIsPresent } from "motion/react"
import { useEffect, useState } from "react"
import { Shimmer } from "./shimmer"

const TICK_MS = 100
// Row by row: each column follows the one before, and the middle row leads.
const PIXEL_DELAYS_MS = [90, 180, 270, 0, 90, 180, 90, 180, 270]

function formatElapsed(elapsedMs: number): string {
  const tenths = Math.floor(elapsedMs / 100)
  const minutes = Math.floor(tenths / 600)
  const seconds = ((tenths % 600) / 10).toFixed(1)
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`
}

export function WaitingIndicator(): React.JSX.Element {
  const isPresent = useIsPresent()
  const [elapsedMs, setElapsedMs] = useState(0)

  useEffect(() => {
    if (!isPresent) return
    const startedAt = Date.now()
    const timer = setInterval(
      () => setElapsedMs(Date.now() - startedAt),
      TICK_MS
    )
    return () => clearInterval(timer)
  }, [isPresent])

  return (
    <div aria-hidden={!isPresent} className="flex items-center gap-2.5">
      <div aria-hidden className="grid grid-cols-3 gap-[1.5px]">
        {PIXEL_DELAYS_MS.map((delay, index) => (
          <span
            key={index}
            className="loading-pixel bg-foreground size-1 rounded-[1px]"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </div>
      <Shimmer className="text-[13px] [animation-duration:1.4s]">
        Churning
      </Shimmer>
      {/* A timer isn't read out as it changes, unlike the rest of the log. */}
      <span
        role="timer"
        className="text-muted-foreground font-mono text-xs tabular-nums"
      >
        {formatElapsed(elapsedMs)}
      </span>
    </div>
  )
}
