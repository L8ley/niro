"use client"

import { usePathname, useSearchParams } from "next/navigation"
import { useEffect, useMemo, useRef } from "react"

declare global {
  interface Window {
    Termly?: { initialize: () => void }
  }
}

const SCRIPT_SRC_BASE = "https://app.termly.io"

export default function TermlyCMP({
  autoBlock,
  websiteUUID,
}: {
  autoBlock?: boolean
  websiteUUID: string
}) {
  const scriptSrc = useMemo(() => {
    const src = new URL(SCRIPT_SRC_BASE)
    src.pathname = `/resource-blocker/${websiteUUID}`
    if (autoBlock) {
      src.searchParams.set("autoBlock", "on")
    }
    return src.toString()
  }, [autoBlock, websiteUUID])

  const isScriptAdded = useRef(false)

  useEffect(() => {
    if (isScriptAdded.current) return
    const script = document.createElement("script")
    script.src = scriptSrc
    script.async = true
    document.head.appendChild(script)
    isScriptAdded.current = true
  }, [scriptSrc])

  const pathname = usePathname()
  const searchParams = useSearchParams()

  useEffect(() => {
    window.Termly?.initialize()
  }, [pathname, searchParams])

  return null
}
