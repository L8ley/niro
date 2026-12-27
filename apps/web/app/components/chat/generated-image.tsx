"use client"

import { GridReveal } from "@/components/ui/grid-reveal"
import { getAttachmentSrc } from "@/lib/attachment-url"
import type { GeneratedImage as GeneratedImageData } from "@/lib/message-utils"
import { DownloadSimple } from "@phosphor-icons/react"
import { Button as ButtonPrimitive } from "@ui-sdk/react/button"
import { useState } from "react"
import { ImageLightbox } from "./image-lightbox"

const ASPECT_RATIO: Record<string, number> = {
  "1536x1024": 3 / 2,
  "1024x1536": 2 / 3,
}

export function GeneratedImage({
  url,
  prompt,
  mediaType,
  size,
}: GeneratedImageData) {
  const [revealed, setRevealed] = useState(false)
  const src = getAttachmentSrc(url)
  const aspect = ASPECT_RATIO[size ?? ""] ?? 1

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation()
    const ext = mediaType?.split("/")[1] ?? "png"
    try {
      const res = await fetch(src)
      const blob = await res.blob()
      const href = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = href
      a.download = `${(prompt || "generated-image").slice(0, 40).trim()}.${ext}`
      a.click()
      URL.revokeObjectURL(href)
    } catch {
      window.open(src, "_blank", "noopener,noreferrer")
    }
  }

  return (
    <div className="group/genimg relative my-2 w-full max-w-md">
      <ImageLightbox src={src} alt={prompt || "Generated image"}>
        <ButtonPrimitive
          type="button"
          className="ring-border/60 relative block w-full cursor-zoom-in overflow-hidden rounded-2xl shadow-sm ring-1"
        >
          <GridReveal
            src={src}
            alt={prompt || "Generated image"}
            aspect={aspect}
            caption="Generating image…"
            onRevealComplete={() => setRevealed(true)}
            className="rounded-[inherit]"
          />
        </ButtonPrimitive>
      </ImageLightbox>

      {revealed && (
        <ButtonPrimitive
          type="button"
          onClick={handleDownload}
          aria-label="Download image"
          className="absolute top-2 right-2 z-10 flex size-8 items-center justify-center rounded-full bg-black/45 text-white opacity-0 backdrop-blur-md transition-opacity duration-150 group-hover/genimg:opacity-100 hover:bg-black/65 focus-visible:opacity-100 max-sm:opacity-100"
        >
          <DownloadSimple className="size-4" weight="bold" />
        </ButtonPrimitive>
      )}
    </div>
  )
}

export function GeneratingImagePlaceholder({ size }: { size?: string }) {
  return (
    <GridReveal
      aspect={ASPECT_RATIO[size ?? ""] ?? 1}
      caption="Generating image…"
      role="status"
      aria-label="Generating image"
      className="my-2 w-full max-w-md border"
    />
  )
}
