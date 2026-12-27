"use client"

import { PopoverContentAuth } from "@/app/components/chat-input/popover-content-auth"
import { SettingsDialog } from "@/app/components/layout/settings/settings-dialog"
import { Button } from "@/components/ui/button"
import { TooltipContent } from "@/components/ui/tooltip"
import { useKeyShortcut } from "@/lib/hooks/use-key-shortcut"
import { useModelCatalog } from "@/lib/model-store/provider"
import { filterAndSortModels } from "@/lib/model-store/utils"
import { STANDARD_TRANSITION_SECONDS } from "@/lib/motion"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { cn } from "@/lib/utils"
import { CaretDownIcon } from "@phosphor-icons/react"
import { Popover, PopoverTrigger } from "@ui-sdk/react/popover"
import { Select, SelectTrigger } from "@ui-sdk/react/select"
import { Tooltip, TooltipTrigger } from "@ui-sdk/react/tooltip"
import { AnimatePresence, m, useReducedMotion } from "motion/react"
import { useSearchParams } from "next/navigation"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { MakerIcon } from "./maker-icon"
import { ModelAccessDialog } from "./model-access-dialog"
import { ModelList } from "./model-list"

type ModelSelectorProps = {
  selectedModelId: string
  setSelectedModelId: (modelId: string) => void
  className?: string
  isUserAuthenticated?: boolean
}

const CATALOG_MESSAGES = {
  loading: "Loading models...",
  error: "Models unavailable",
  ready: undefined,
}

const isPickerShortcut = (event: KeyboardEvent) =>
  event.metaKey && event.shiftKey && event.key.toLowerCase() === "p"

export function ModelSelector({
  selectedModelId,
  setSelectedModelId,
  className,
  isUserAuthenticated = true,
}: ModelSelectorProps): React.JSX.Element {
  const { models, catalogStatus } = useModelCatalog()
  const [isListOpen, setIsListOpen] = useState(false)

  useKeyShortcut(isPickerShortcut, () => {
    if (isUserAuthenticated) setIsListOpen((isOpen) => !isOpen)
  })

  const selectedModel = models.find(({ id }) => id === selectedModelId)
  const catalogMessage = CATALOG_MESSAGES[catalogStatus]
  const missingModelLabel = selectedModelId
    ? "Model unavailable"
    : "Select model"

  const label = catalogMessage ?? selectedModel?.name ?? missingModelLabel
  const shouldReduceMotion = useReducedMotion()
  const transition = { duration: shouldReduceMotion ? 0 : 0.16 }
  const labelRef = useRef<HTMLSpanElement>(null)
  const previousWidth = useRef<number>(null)

  useLayoutEffect(() => {
    const element = labelRef.current
    if (!element || shouldReduceMotion) return

    const start = previousWidth.current
    const end = element.getBoundingClientRect().width
    previousWidth.current = end
    if (start === null || start === end) return

    const animation = element.animate(
      { width: [`${start}px`, `${end}px`] },
      { duration: STANDARD_TRANSITION_SECONDS * 1000, easing: "ease-out" }
    )
    return () => animation.cancel()
  }, [label, shouldReduceMotion])

  const button = (
    <Button
      variant="outline"
      aria-label="Select model"
      className={cn(
        "dark:bg-secondary h-9 min-w-0 shrink justify-between px-3",
        className
      )}
    >
      {selectedModel && (
        <span className="relative flex shrink-0">
          <AnimatePresence initial={false} mode="popLayout">
            <m.span
              key={selectedModel.baseProviderId}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={transition}
            >
              <MakerIcon makerId={selectedModel.baseProviderId} />
            </m.span>
          </AnimatePresence>
        </span>
      )}
      <span
        ref={labelRef}
        className="relative min-w-0 overflow-hidden text-left"
      >
        <AnimatePresence initial={false} mode="popLayout">
          <m.span
            key={label}
            className="block truncate"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={transition}
          >
            {label}
          </m.span>
        </AnimatePresence>
      </span>
      <CaretDownIcon className="size-4 opacity-50" aria-hidden />
    </Button>
  )

  if (!isUserAuthenticated) {
    return (
      <Popover>
        <Tooltip>
          <TooltipTrigger render={<PopoverTrigger render={button} />} />
          <TooltipContent>Select a model</TooltipContent>
        </Tooltip>
        <PopoverContentAuth />
      </Popover>
    )
  }

  return (
    <SignedInPicker
      button={button}
      catalogMessage={catalogMessage}
      selectedModelId={selectedModelId}
      setSelectedModelId={setSelectedModelId}
      isListOpen={isListOpen}
      setIsListOpen={setIsListOpen}
    />
  )
}

type SignedInPickerProps = Pick<
  ModelSelectorProps,
  "selectedModelId" | "setSelectedModelId"
> & {
  button: React.ReactElement<React.ComponentProps<typeof Button>>
  catalogMessage?: string
  isListOpen: boolean
  setIsListOpen: (isOpen: boolean) => void
}

function SignedInPicker({
  button,
  catalogMessage,
  selectedModelId,
  setSelectedModelId,
  isListOpen,
  setIsListOpen,
}: SignedInPickerProps) {
  const { models, favoriteModels } = useModelCatalog()
  const { isModelHidden } = useUserPreferences()
  const searchParams = useSearchParams()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [query, setQuery] = useState("")
  const [highlightedModelId, setHighlightedModelId] = useState<string | null>(
    null
  )
  const [lockedModelId, setLockedModelId] = useState<string | null>(null)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)

  const listedModels = filterAndSortModels(
    models,
    favoriteModels,
    query,
    isModelHidden,
    selectedModelId
  )
  const highlightedModel = listedModels.find(
    ({ id }) => id === highlightedModelId
  )
  const requestedModelId = searchParams.get("requestedModel")
  const visibleModels = models.filter(({ id }) => !isModelHidden(id))
  const modelNeedingAccess = searchParams.has("settings")
    ? undefined
    : visibleModels.find(({ id }) => id === (lockedModelId ?? requestedModelId))
  const isAccessDialogOpen = modelNeedingAccess !== undefined

  // The dialog unmounts as it closes, so it can't return focus itself.
  useEffect(() => {
    if (!isAccessDialogOpen) return
    const trigger = triggerRef.current
    return () => trigger?.focus()
  }, [isAccessDialogOpen])

  const closeAccessDialog = () => {
    setLockedModelId(null)
    if (requestedModelId === null) return
    const url = new URL(window.location.href)
    url.searchParams.delete("requestedModel")
    window.history.replaceState(null, "", url)
  }

  const chooseModel = (
    modelId: string | null,
    details: { cancel: () => void }
  ) => {
    const model = listedModels.find(({ id }) => id === modelId)
    if (!model) return
    if (model.accessible) {
      setSelectedModelId(model.id)
      return
    }
    details.cancel()
    setIsListOpen(false)
    setLockedModelId(model.id)
  }

  return (
    <>
      <Select
        value={selectedModelId || null}
        onValueChange={chooseModel}
        open={isListOpen}
        onOpenChange={setIsListOpen}
        query={query}
        onQueryChange={setQuery}
        filter={false}
        onHighlight={setHighlightedModelId}
        presentation="auto"
      >
        <Tooltip>
          <TooltipTrigger
            render={<SelectTrigger ref={triggerRef} render={button} />}
          />
          <TooltipContent>Switch model ⌘⇧P</TooltipContent>
        </Tooltip>
        <ModelList
          models={listedModels}
          favoriteModels={favoriteModels}
          highlightedModel={highlightedModel}
          catalogMessage={catalogMessage}
          triggerRef={triggerRef}
          onManageModels={() => {
            setIsListOpen(false)
            setIsSettingsOpen(true)
          }}
        />
      </Select>
      <SettingsDialog
        open={isSettingsOpen}
        onOpenChange={setIsSettingsOpen}
        initialTab="models"
        finalFocus={() => triggerRef.current}
      />
      {modelNeedingAccess && (
        <ModelAccessDialog
          model={modelNeedingAccess}
          alternative={visibleModels.find(({ accessible }) => accessible)}
          isReturning={modelNeedingAccess.id === requestedModelId}
          onClose={closeAccessDialog}
          onChoose={setSelectedModelId}
        />
      )}
    </>
  )
}
