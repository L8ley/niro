import { Markdown } from "@/components/common/markdown"
import { getSources } from "@/lib/get-sources"
import {
  getGeneratedImagesFromParts,
  getImageGenerationLimit,
  getPendingImageGeneration,
  getReasoningFromParts,
} from "@/lib/message-utils"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import type { UIMessage } from "ai"
import { useRef } from "react"
import { GeneratedImage, GeneratingImagePlaceholder } from "./generated-image"
import { MessageControls } from "./message-controls"
import { QuoteButton } from "./quote-button"
import { Reasoning } from "./reasoning"
import { SourcesList } from "./sources-list"
import { ToolInvocation } from "./tool-invocation"
import { UsageLimitNotice } from "./usage-limit-notice"
import { useQuoteSelection } from "./use-quote-selection"

type MessageAssistantProps = {
  messageId: string
  parts: UIMessage["parts"]
  children: string
  modelName?: string
  isStreaming?: boolean
  copied?: boolean
  copyToClipboard?: () => void
  onReload?: () => void
  onQuote?: (text: string, messageId: string) => void
}

export function MessageAssistant({
  messageId,
  parts,
  children,
  modelName,
  isStreaming = false,
  copied,
  copyToClipboard,
  onReload,
  onQuote,
}: MessageAssistantProps): React.JSX.Element {
  const { preferences } = useUserPreferences()
  const containerRef = useRef<HTMLDivElement>(null)
  const { selection, clearSelection } = useQuoteSelection(
    containerRef,
    Boolean(onQuote)
  )

  const reasoning = getReasoningFromParts(parts)
  const images = getGeneratedImagesFromParts(parts)
  const pendingImage = getPendingImageGeneration(parts)
  const imageLimit = getImageGenerationLimit(parts)
  const sources = getSources(parts)
  const hasText = Boolean(children.trim())

  return (
    <div ref={containerRef} className="relative flex w-full flex-col gap-2">
      {reasoning?.trim() && (
        <Reasoning isStreaming={isStreaming}>{reasoning}</Reasoning>
      )}
      {preferences.showToolInvocations && (
        <ToolInvocation toolInvocations={parts} isStreaming={isStreaming} />
      )}
      {images.map((image) => (
        <GeneratedImage key={image.url} {...image} />
      ))}
      {images.length === 0 && pendingImage && (
        <GeneratingImagePlaceholder size={pendingImage.size} />
      )}
      {imageLimit && <UsageLimitNotice notice={imageLimit} />}
      {hasText && <Markdown isStreaming={isStreaming}>{children}</Markdown>}
      {sources.length > 0 && <SourcesList sources={sources} />}
      {hasText && !isStreaming && (
        <div className="flex items-center">
          <MessageControls
            modelLabel={modelName}
            copied={copied}
            onCopy={copyToClipboard}
            onReload={onReload}
          />
        </div>
      )}
      {selection && onQuote && (
        <QuoteButton
          mousePosition={selection.position}
          messageContainerRef={containerRef}
          onQuote={() => {
            onQuote(selection.text, messageId)
            clearSelection()
          }}
          onDismiss={clearSelection}
        />
      )}
    </div>
  )
}
