import { Markdown } from "@/components/common/markdown"
import { Collapsible, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { CollapseCaret, CollapsePanel, useOpenWhileStreaming } from "./collapse"
import { Shimmer } from "./shimmer"

const LABEL = "Reasoning"

export function Reasoning({
  children,
  isStreaming,
}: {
  children: string
  isStreaming: boolean
}): React.JSX.Element {
  const [isOpen, setIsOpen] = useOpenWhileStreaming(isStreaming)

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <CollapsibleTrigger className="text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors">
        {isStreaming ? <Shimmer className="text-sm">{LABEL}</Shimmer> : LABEL}
        <CollapseCaret className="size-3" />
      </CollapsibleTrigger>
      <CollapsePanel>
        <div className="mt-2 border-l pl-4">
          <Markdown className="text-muted-foreground text-sm">
            {children}
          </Markdown>
        </div>
      </CollapsePanel>
    </Collapsible>
  )
}
