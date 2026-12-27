import { Button } from "@/components/ui/button"
import {
  getFileAttachments,
  getReplyModel,
  getTextFromParts,
  hasRenderableAssistantOutput,
} from "@/lib/message-utils"
import { useModelCatalog } from "@/lib/model-store/provider"
import { QUICK_FADE_SECONDS } from "@/lib/motion"
import { useProjects } from "@/lib/projects/use-projects"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { cn } from "@/lib/utils"
import { CaretDown, FolderIcon, PlusIcon } from "@phosphor-icons/react"
import type { ChatStatus, UIMessage } from "ai"
import { AnimatePresence, m, useReducedMotion } from "motion/react"
import Link from "next/link"
import { useEffect, useState } from "react"
import { useStickToBottom } from "use-stick-to-bottom"
import { MessageAssistant } from "./message-assistant"
import { MessageUser } from "./message-user"
import { useCopyText } from "./use-copy-text"
import { WaitingIndicator } from "./waiting-indicator"

type ConversationProps = {
  messages: UIMessage[]
  status?: ChatStatus
  projectId?: string
  canChangeMessages?: boolean
  onDelete: (id: string) => void
  onEdit: (id: string, text: string) => void
  onReload: () => void
  onQuote?: (text: string, messageId: string) => void
}

function ProjectLink({ projectId }: { projectId: string }) {
  const { data } = useProjects()
  const project = data?.find((project) => project.id === projectId)
  return (
    <Link
      href={`/p/${projectId}`}
      className="bg-background text-muted-foreground hover:text-foreground mt-app-header mx-auto flex min-h-11 w-full max-w-3xl shrink-0 items-center gap-2 px-4 text-sm"
    >
      <FolderIcon aria-hidden className="shrink-0" />
      <span className="min-w-0 truncate">{project?.name ?? "Project"}</span>
      <span className="ml-auto flex shrink-0 items-center gap-1 text-xs">
        <PlusIcon aria-hidden />
        New chat
        <span className="sr-only">in project</span>
      </span>
    </Link>
  )
}

// Each of your messages, together with everything that follows it.
function groupIntoExchanges(messages: UIMessage[]): UIMessage[][] {
  const exchanges: UIMessage[][] = []
  for (const message of messages) {
    const current = exchanges.at(-1)
    if (!current || message.role === "user") exchanges.push([message])
    else current.push(message)
  }
  return exchanges
}

type MessageRowProps = Omit<ConversationProps, "messages" | "projectId"> & {
  message: UIMessage
  isLast: boolean
}

function MessageRow({
  message,
  isLast,
  status,
  canChangeMessages = true,
  onDelete,
  onEdit,
  onReload,
  onQuote,
}: MessageRowProps) {
  const { models } = useModelCatalog()
  const text = getTextFromParts(message.parts)
  const copyText = useCopyText(text)

  if (message.role === "user") {
    return (
      <MessageUser
        {...copyText}
        id={message.id}
        canChangeMessages={canChangeMessages}
        onEdit={onEdit}
        onDelete={onDelete}
        attachments={getFileAttachments(message)}
        hasLaterMessages={!isLast}
      >
        {text}
      </MessageUser>
    )
  }

  const modelId = getReplyModel(message)
  return (
    <MessageAssistant
      {...copyText}
      messageId={message.id}
      parts={message.parts}
      modelName={models.find(({ id }) => id === modelId)?.name ?? modelId}
      isStreaming={isLast && status === "streaming"}
      onReload={
        canChangeMessages && isLast && status !== "submitted"
          ? onReload
          : undefined
      }
      onQuote={onQuote}
    >
      {text}
    </MessageAssistant>
  )
}

export function Conversation({
  messages,
  status = "ready",
  projectId,
  ...actions
}: ConversationProps): React.JSX.Element {
  const { scrollRef, contentRef, isAtBottom, scrollToBottom } =
    useStickToBottom({ initial: "instant", resize: "smooth" })
  const { preferences } = useUserPreferences()
  const shouldReduceMotion = useReducedMotion()
  const fadeDuration = shouldReduceMotion ? 0 : QUICK_FADE_SECONDS
  const [initialCount] = useState(messages.length)

  useEffect(() => {
    if (status === "submitted") void scrollToBottom()
  }, [status, scrollToBottom])

  const visibleMessages = messages.filter(
    (message) =>
      message.role === "user" ||
      hasRenderableAssistantOutput(message, preferences.showToolInvocations)
  )
  const lastMessage = messages.at(-1)
  const isGenerating = status === "submitted" || status === "streaming"
  const isWaiting =
    status === "submitted" ||
    (status === "streaming" && visibleMessages.at(-1)?.role !== "assistant")
  const isLive = isGenerating || messages.length > initialCount
  const exchanges = groupIntoExchanges(visibleMessages)

  return (
    <div className="relative flex min-h-0 w-full flex-1 flex-col">
      {projectId ? (
        <ProjectLink projectId={projectId} />
      ) : (
        <div className="from-background pointer-events-none absolute inset-x-0 top-0 z-10 h-[calc(var(--spacing-app-header)+1rem)] bg-linear-to-b from-(length:--spacing-app-header) to-transparent lg:hidden" />
      )}
      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          role="log"
          className="[container-type:size] h-full overflow-y-auto [scrollbar-gutter:stable_both-edges]"
        >
          <div
            ref={contentRef}
            className={cn("pb-4", projectId ? "pt-2" : "pt-20")}
          >
            {exchanges.map((exchange, index) => {
              const isLastExchange = index === exchanges.length - 1
              const isLiveExchange = isLastExchange && isLive
              return (
                <div
                  key={exchange[0].id}
                  className={cn(
                    "relative",
                    isLiveExchange &&
                      (projectId
                        ? "min-h-[calc(100cqh-1.5rem)]"
                        : "min-h-scroll-anchor")
                  )}
                >
                  {exchange.map((message) => {
                    const isLast = message.id === lastMessage?.id
                    return (
                      <div
                        key={message.id}
                        className={cn(
                          "group/message mx-auto w-full max-w-3xl px-6 pb-2",
                          isLast && message.role === "assistant" && "pb-10",
                          isLiveExchange &&
                            message.role === "user" &&
                            "motion-safe:transition-[translate,opacity] motion-safe:duration-(--motion-standard) motion-safe:ease-out motion-safe:starting:translate-y-1.5 motion-safe:starting:opacity-0",
                          isLiveExchange &&
                            message.role === "assistant" &&
                            "motion-safe:transition-opacity motion-safe:duration-(--motion-quick) motion-safe:starting:opacity-0"
                        )}
                      >
                        <MessageRow
                          {...actions}
                          message={message}
                          isLast={isLast}
                          status={status}
                        />
                      </div>
                    )
                  })}
                  {isLastExchange && (
                    <AnimatePresence mode="popLayout">
                      {isWaiting && (
                        <m.div
                          key="waiting"
                          className="pointer-events-none mx-auto w-full max-w-3xl px-6 pb-2"
                          initial={shouldReduceMotion ? false : { opacity: 0 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{
                            duration: fadeDuration,
                            ease: [0.2, 0.9, 0.3, 1],
                          }}
                        >
                          <WaitingIndicator />
                        </m.div>
                      )}
                    </AnimatePresence>
                  )}
                </div>
              )
            })}
          </div>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-[18px] mx-auto flex w-full max-w-3xl justify-end px-[30px]">
          <AnimatePresence>
            {!isAtBottom && (
              <m.div
                className="pointer-events-auto"
                initial={{ opacity: 0, y: 16, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 16, scale: 0.95 }}
                transition={{ duration: fadeDuration }}
              >
                <Button
                  variant="outline"
                  size="icon"
                  className="size-10 rounded-full"
                  aria-label="Scroll to bottom"
                  onClick={() => void scrollToBottom()}
                >
                  <CaretDown aria-hidden className="size-5" />
                </Button>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}
