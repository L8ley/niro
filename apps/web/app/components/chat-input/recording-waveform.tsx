import { useEffect, useState } from "react"

const BAR_COUNT = 11
const SAMPLE_INTERVAL_MS = 50
const MIN_BAR_SCALE = 0.1

export function RecordingWaveform({
  stream,
}: {
  stream: MediaStream
}): React.JSX.Element | null {
  const [levels, setLevels] = useState<number[]>([])

  useEffect(() => {
    if (typeof AudioContext === "undefined") return

    let context: AudioContext | undefined
    try {
      context = new AudioContext()
      const analyser = context.createAnalyser()
      context.createMediaStreamSource(stream).connect(analyser)
      const samples = new Float32Array(analyser.fftSize)
      const interval = window.setInterval(() => {
        analyser.getFloatTimeDomainData(samples)
        let peak = 0
        for (const sample of samples) peak = Math.max(peak, Math.abs(sample))
        // Compress the range so quiet speech still moves the bars.
        const level = Math.min(1, Math.sqrt(peak))
        setLevels((previous) => [...previous.slice(1 - BAR_COUNT), level])
      }, SAMPLE_INTERVAL_MS)

      return () => {
        window.clearInterval(interval)
        void context?.close()
      }
    } catch (error) {
      void context?.close()
      console.error("Could not display microphone levels:", error)
    }
  }, [stream])

  if (!levels.length) return null

  return (
    <span className="flex w-12 items-center justify-end gap-0.5 pr-1.5">
      {levels.map((level, index) => (
        <span
          key={index}
          className="h-5 w-0.5 rounded-full bg-current transition-transform duration-75"
          style={{ transform: `scaleY(${Math.max(MIN_BAR_SCALE, level)})` }}
        />
      ))}
    </span>
  )
}
