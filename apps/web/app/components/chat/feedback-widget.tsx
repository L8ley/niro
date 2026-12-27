"use client"

import { FeedbackForm } from "@/app/components/layout/feedback/feedback-form"
import { buttonVariants } from "@/components/ui/button"
import { PopoverContent } from "@/components/ui/popover"
import { useBreakpoint } from "@/lib/hooks/use-breakpoint"
import { cn } from "@/lib/utils"
import { QuestionMark } from "@phosphor-icons/react"
import { Popover, PopoverTitle, PopoverTrigger } from "@ui-sdk/react/popover"
import { useState } from "react"

export function FeedbackWidget({
  authUserId,
}: {
  authUserId?: string
}): React.JSX.Element | null {
  const wouldCoverComposer = useBreakpoint(896)
  const [isOpen, setIsOpen] = useState(false)

  if (!authUserId || wouldCoverComposer) return null

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label="Help"
            className={cn(
              buttonVariants({ variant: "outline", size: "icon" }),
              "border-border hover:bg-secondary fixed right-1 bottom-1 z-50 size-6 rounded-full shadow-md"
            )}
          >
            <QuestionMark aria-hidden />
          </button>
        }
      />
      <PopoverContent
        side="top"
        align="end"
        sideOffset={8}
        className="w-80 max-w-[calc(100vw-2rem)] rounded-xl p-0 shadow-lg shadow-black/5"
      >
        <PopoverTitle className="sr-only">Feedback</PopoverTitle>
        <FeedbackForm userId={authUserId} setIsOpen={setIsOpen} />
      </PopoverContent>
    </Popover>
  )
}
