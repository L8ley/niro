import { toast } from "@/lib/toast"
import { useEffect, useState } from "react"

const COPIED_SHOWN_MS = 1_000

type CopyText = {
  copied: boolean
  copyToClipboard: () => Promise<void>
}

export function useCopyText(text: string): CopyText {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), COPIED_SHOWN_MS)
    return () => clearTimeout(timer)
  }, [copied])

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      toast({ title: "Couldn't copy the text", status: "error" })
    }
  }

  return { copied, copyToClipboard }
}
