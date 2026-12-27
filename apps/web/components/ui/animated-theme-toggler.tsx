"use client"

import { cn } from "@/lib/utils"
import { Button } from "@ui-sdk/react/button"
import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { useCallback, useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"

interface AnimatedThemeTogglerProps extends React.ComponentProps<
  typeof Button
> {
  duration?: number
}

export const AnimatedThemeToggler = ({
  className,
  duration = 400,
  ...props
}: AnimatedThemeTogglerProps) => {
  const { setTheme, resolvedTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)

  // Avoid hydration mismatch
  useEffect(() => {
    setMounted(true)
  }, [])

  const isDark = resolvedTheme === "dark"

  const toggleTheme = useCallback(async () => {
    if (!buttonRef.current || typeof document === "undefined") return

    const newTheme = isDark ? "light" : "dark"

    if (!document.startViewTransition) {
      setTheme(newTheme)
      return
    }

    // Compute position before starting transition to minimize gap
    // between .ready and animate()
    const { top, left, width, height } =
      buttonRef.current.getBoundingClientRect()
    const x = left + width / 2
    const y = top + height / 2
    const maxRadius = Math.hypot(
      Math.max(left, window.innerWidth - left),
      Math.max(top, window.innerHeight - top)
    )

    document.documentElement.classList.add("theme-transition")

    const transition = document.startViewTransition(() => {
      flushSync(() => {
        setTheme(newTheme)
      })
    })

    await transition.ready

    document.documentElement.animate(
      {
        clipPath: [
          `circle(0px at ${x}px ${y}px)`,
          `circle(${maxRadius}px at ${x}px ${y}px)`,
        ],
      },
      {
        duration,
        easing: "ease-in-out",
        fill: "forwards",
        pseudoElement: "::view-transition-new(root)",
      }
    )

    await transition.finished
    document.documentElement.classList.remove("theme-transition")
  }, [isDark, setTheme, duration])

  if (!mounted) {
    return (
      <Button
        aria-label="Toggle theme"
        suppressHydrationWarning
        className={cn(
          "icon-press bg-background hover:bg-muted text-muted-foreground flex size-8 items-center justify-center rounded-full transition-colors",
          className
        )}
        {...props}
      >
        <div className="size-4" />
      </Button>
    )
  }

  return (
    <Button
      ref={buttonRef}
      onClick={toggleTheme}
      className={cn(
        "icon-press bg-background hover:bg-muted text-muted-foreground flex size-8 items-center justify-center rounded-full transition-colors",
        className
      )}
      {...props}
    >
      {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
      <span className="sr-only">Toggle theme</span>
    </Button>
  )
}
