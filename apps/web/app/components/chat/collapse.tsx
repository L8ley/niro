import { cn } from "@/lib/utils"
import { CaretDown } from "@phosphor-icons/react"
import { CollapsiblePanel } from "@ui-sdk/react/collapsible"
import { useState, type ReactNode } from "react"

// Follows the stream, except for a choice made since it last started or ended.
export function useOpenWhileStreaming(
  isStreaming: boolean
): [isOpen: boolean, setIsOpen: (isOpen: boolean) => void] {
  const [choice, setChoice] = useState({ isStreaming, isOpen: isStreaming })
  const isOpen =
    choice.isStreaming === isStreaming ? choice.isOpen : isStreaming
  return [isOpen, (isOpen) => setChoice({ isStreaming, isOpen })]
}

export function CollapseCaret({
  className,
}: {
  className?: string
}): React.JSX.Element {
  return (
    <CaretDown
      aria-hidden
      className={cn(
        "size-4 shrink-0 transition-transform duration-200 in-[[data-slot=collapsible-trigger][data-open]]:rotate-180 motion-reduce:transition-none",
        className
      )}
    />
  )
}

export function CollapsePanel({
  children,
}: {
  children: ReactNode
}): React.JSX.Element {
  return (
    <CollapsiblePanel className="h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-200 ease-out data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0 motion-reduce:transition-none">
      {children}
    </CollapsiblePanel>
  )
}
