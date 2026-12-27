import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { ComponentProps } from "react"

export function RoundButton({
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, "variant" | "size">): React.JSX.Element {
  return (
    <Button
      variant="outline"
      size="icon"
      className={cn(
        "dark:bg-secondary dark:hover:bg-accent rounded-full bg-transparent shadow-none transition-colors duration-(--motion-quick) motion-reduce:transition-none dark:border-transparent",
        className
      )}
      {...props}
    />
  )
}
