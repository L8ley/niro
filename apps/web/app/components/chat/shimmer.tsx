import { cn } from "@/lib/utils"

export function Shimmer({
  className,
  children,
}: {
  className?: string
  children: string
}): React.JSX.Element {
  return (
    <span
      className={cn(
        "animate-[shimmer_4s_linear_infinite] bg-linear-to-r from-(--muted-foreground) from-60% via-[color-mix(in_oklab,var(--muted-foreground),white_75%)] via-75% to-(--muted-foreground) to-90% bg-size-[200%_100%] bg-clip-text text-transparent motion-reduce:animate-none",
        className
      )}
    >
      {children}
    </span>
  )
}
