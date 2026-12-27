"use client"

import { getFavicon } from "@/lib/site-address"
import { cn } from "@/lib/utils"
import Image from "next/image"
import { useState } from "react"

type SiteIconProps = {
  url: string
  size: number
  className?: string
}

export function SiteIcon({
  url,
  size,
  className,
}: SiteIconProps): React.JSX.Element {
  const [failedSrc, setFailedSrc] = useState<string>()
  const src = getFavicon(url)

  if (!src || src === failedSrc) {
    return (
      <span
        aria-hidden
        className={cn(
          "bg-muted-foreground/25 inline-block shrink-0 rounded-full",
          className
        )}
        style={{ width: size, height: size }}
      />
    )
  }
  return (
    <Image
      src={src}
      alt=""
      width={size}
      height={size}
      className={cn("shrink-0 rounded-full", className)}
      onError={() => setFailedSrc(src)}
    />
  )
}
