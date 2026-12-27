"use client"

import { SendRecovery } from "@/app/components/chat/send-recovery"
import type { useFileUpload } from "@/app/components/chat/use-file-upload"
import { ModelSelector } from "@/app/components/model-selector/base"
import { Button } from "@/components/ui/button"
import { TooltipContent } from "@/components/ui/tooltip"
import { APP_NAME } from "@/lib/config"
import { useModelCatalog } from "@/lib/model-store/provider"
import { cn } from "@/lib/utils"
import type { ModelConfig } from "@niro/shared/models/types"
import { ArrowUp, Stop } from "@phosphor-icons/react"
import { createFileInputController } from "@ui-sdk/react/file-input"
import { Textarea } from "@ui-sdk/react/textarea"
import { Tooltip, TooltipTrigger } from "@ui-sdk/react/tooltip"
import type { ChatStatus } from "ai"
import { AnimatePresence, m } from "motion/react"
import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type ComponentProps,
} from "react"
import { AttachedFiles } from "./attached-files"
import { ButtonFileUpload } from "./button-file-upload"
import { ButtonTools } from "./button-tools"
import { ButtonVoiceInput } from "./button-voice-input"
import { Suggestions } from "./suggestions"

const FIRST_MESSAGE_TRANSITION = {
  duration: 0.32,
  ease: [0.22, 1, 0.36, 1],
} as const

type ChatInputProps = {
  className?: string
  isStarting?: boolean
  value: string
  onValueChange: (value: string) => void
  onSend: () => void
  isSubmitting?: boolean
  isDeleting?: boolean
  status?: ChatStatus
  stop: () => void
  files: File[]
  onFileUpload: (files: File[]) => void
  onFileRemove: (file: File) => void
  uploadFailure?: ReturnType<typeof useFileUpload>["uploadFailure"]
  recovery?: Omit<
    ComponentProps<typeof SendRecovery>,
    "isRetrying" | "isModelAvailable"
  >
  hasSuggestions?: boolean
  selectedModel: string
  onSelectModel: (model: string) => void
  isUserAuthenticated: boolean
  enableSearch: boolean
  setEnableSearch: (enabled: boolean) => void
  quotedText?: { text: string; messageId: string } | null
}

export function ChatInput({
  className,
  isStarting = false,
  value,
  onValueChange,
  onSend,
  isSubmitting = false,
  isDeleting = false,
  status,
  stop,
  files,
  onFileUpload,
  onFileRemove,
  uploadFailure,
  recovery,
  hasSuggestions,
  selectedModel,
  onSelectModel,
  isUserAuthenticated,
  enableSearch,
  setEnableSearch,
  quotedText,
}: ChatInputProps): React.JSX.Element {
  const { models, catalogStatus, refreshAll } = useModelCatalog()
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const shouldFocusNewDraft = useRef(false)
  const insertedQuote = useRef<ChatInputProps["quotedText"]>(null)
  const [fileInput] = useState(createFileInputController)
  const pastedImageCount = useRef(0)

  const model = models.find(({ id }) => id === selectedModel)
  const modelNotice = getModelNotice(catalogStatus, model)
  const isModelAvailable = !modelNotice
  const canUseTools = Boolean(model?.tools)
  const isGenerating = status === "submitted" || status === "streaming"
  const isWaitingForReply = isSubmitting && !isGenerating
  const canSend =
    value.trim() !== "" &&
    !recovery &&
    !isSubmitting &&
    !isDeleting &&
    !isGenerating &&
    isModelAvailable

  useEffect(() => {
    if (catalogStatus === "ready" && !canUseTools && enableSearch) {
      setEnableSearch(false)
    }
  }, [catalogStatus, canUseTools, enableSearch, setEnableSearch])

  useEffect(() => {
    if (!shouldFocusNewDraft.current) return
    shouldFocusNewDraft.current = false
    textareaRef.current?.focus()
  }, [value])

  useEffect(() => {
    if (!quotedText || quotedText === insertedQuote.current) return
    insertedQuote.current = quotedText
    shouldFocusNewDraft.current = true
    const quote = quotedText.text
      .split("\n")
      .map((line) => `> ${line}`)
      .join("\n")
    onValueChange(addParagraph(value, `${quote}\n\n`))
  }, [quotedText, value, onValueChange])

  const send = () => {
    if (canSend) onSend()
  }

  const addSuggestion = (prompt: string) => {
    onValueChange(addParagraph(value, prompt))
    textareaRef.current?.focus()
  }

  const addTranscription = (text: string) => {
    shouldFocusNewDraft.current = true
    onValueChange(value ? `${value} ${text}` : text)
  }

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const images = Array.from(event.clipboardData.items)
      .filter(({ type }) => type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter((file) => file !== null)
    if (images.length === 0) return
    if (!isUserAuthenticated) {
      event.preventDefault()
      return
    }
    if (!model?.vision) return
    fileInput.addFiles(
      images.map((image) => {
        pastedImageCount.current += 1
        return renamePastedImage(image, pastedImageCount.current)
      })
    )
  }

  return (
    <m.div
      layout="position"
      layoutDependency={isStarting}
      transition={isGenerating ? FIRST_MESSAGE_TRANSITION : { duration: 0 }}
      className={cn("relative w-full max-w-3xl shrink-0", className)}
    >
      <div className="relative z-10 px-2">
        {recovery && (
          <SendRecovery
            key={recovery.failure.turn.id}
            {...recovery}
            isRetrying={isSubmitting || isGenerating}
            isModelAvailable={isModelAvailable}
          />
        )}
        <div className="bg-popover border-input rounded-3xl border pt-1 shadow-xs backdrop-blur-xl">
          <AttachedFiles
            files={files}
            isUploading={isWaitingForReply}
            onFileRemove={onFileRemove}
          />
          {uploadFailure && (
            <div className="flex items-start gap-2 px-4 pt-2 text-sm">
              <div
                role="alert"
                className="text-destructive min-w-0 flex-1 wrap-anywhere"
              >
                <p className="font-medium">{uploadFailure.file.name}</p>
                <p>{uploadFailure.message}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={!canSend}
                focusableWhenDisabled
                onClick={send}
              >
                Retry
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={isWaitingForReply}
                focusableWhenDisabled
                onClick={() => onFileRemove(uploadFailure.file)}
              >
                Remove
              </Button>
            </div>
          )}
          <div aria-live="polite">
            {modelNotice && (
              <p
                className={
                  catalogStatus === "loading"
                    ? "sr-only"
                    : "text-muted-foreground px-4 pt-2 text-sm"
                }
              >
                {modelNotice}
              </p>
            )}
          </div>
          {catalogStatus === "error" && (
            <Button
              variant="outline"
              size="sm"
              className="mt-2 ml-4"
              onClick={() => refreshAll()}
            >
              Retry models
            </Button>
          )}
          <Textarea
            ref={textareaRef}
            aria-label="Message"
            placeholder={`Ask ${APP_NAME}`}
            autoFocus
            rows={1}
            autoResize
            submitShortcut="enter"
            readOnly={isWaitingForReply}
            value={value}
            onValueChange={onValueChange}
            onSubmit={send}
            onPaste={handlePaste}
            className="text-primary placeholder:text-muted-foreground block max-h-50 min-h-11 w-full resize-none bg-transparent pt-3 pr-3 pb-2 pl-4 text-base leading-[1.3] outline-none"
          />
          <div className="mt-3 flex items-center justify-between gap-2 p-2">
            <div className="flex min-w-0 items-center gap-1 sm:gap-2">
              <ButtonFileUpload
                controller={fileInput}
                files={files}
                onFileUpload={onFileUpload}
                isUserAuthenticated={isUserAuthenticated}
                model={selectedModel}
              />
              <ModelSelector
                selectedModelId={selectedModel}
                setSelectedModelId={onSelectModel}
                isUserAuthenticated={isUserAuthenticated}
                className="rounded-full"
              />
              {canUseTools && (
                <ButtonTools
                  enableSearch={enableSearch}
                  setEnableSearch={setEnableSearch}
                  isAuthenticated={isUserAuthenticated}
                />
              )}
              <ButtonVoiceInput
                onTranscription={addTranscription}
                isUserAuthenticated={isUserAuthenticated}
                disabled={isGenerating}
              />
            </div>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    size="icon"
                    aria-label={isGenerating ? "Stop" : "Send message"}
                    disabled={!isGenerating && !canSend}
                    focusableWhenDisabled
                    onClick={isGenerating ? stop : send}
                    data-generating={isGenerating || undefined}
                    className="group/send relative rounded-full transition-[background-color,opacity] duration-(--motion-quick) motion-reduce:transition-none"
                  >
                    <ArrowUp
                      aria-hidden
                      className="absolute transition-[scale,opacity] duration-(--motion-quick) ease-out group-data-generating/send:scale-75 group-data-generating/send:opacity-0 motion-reduce:transition-none"
                    />
                    <Stop
                      aria-hidden
                      weight="fill"
                      className="absolute scale-75 opacity-0 transition-[scale,opacity] duration-(--motion-quick) ease-out group-data-generating/send:scale-100 group-data-generating/send:opacity-100 motion-reduce:transition-none"
                    />
                  </Button>
                }
              />
              <TooltipContent>{isGenerating ? "Stop" : "Send"}</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </div>
      <AnimatePresence initial={false} mode="popLayout">
        {hasSuggestions && files.length === 0 && (
          <Suggestions key="suggestions" onSelect={addSuggestion} />
        )}
      </AnimatePresence>
    </m.div>
  )
}

function getModelNotice(
  catalogStatus: ReturnType<typeof useModelCatalog>["catalogStatus"],
  model: ModelConfig | undefined
): string | undefined {
  if (catalogStatus === "loading") return "Loading models..."
  if (catalogStatus === "error")
    return "Unable to load models. Please try again."
  if (!model) return "This model is no longer available. Choose another model."
  if (model.accessible === false)
    return "This model requires Premium or an OpenRouter key. Choose another model."
}

function addParagraph(draft: string, text: string): string {
  const existing = draft.trimEnd()
  return existing ? `${existing}\n\n${text}` : text
}

function renamePastedImage(image: File, number: number): File {
  const extension = image.type.slice("image/".length).split("+")[0]
  return new File([image], `Pasted ${number}.${extension}`, {
    type: image.type,
  })
}
