import { cn } from "@/lib/utils"
import Image from "next/image"

type BannerProps = {
  picture: "valley" | "lake"
  className: string
  priority?: boolean
}

export function Banner({
  picture,
  className,
  priority,
}: BannerProps): React.JSX.Element {
  return (
    <Image
      src={`/banner_${picture}.jpg`}
      alt=""
      width={1344}
      height={576}
      sizes="28rem"
      priority={priority}
      className={cn("w-full object-cover", className)}
    />
  )
}
