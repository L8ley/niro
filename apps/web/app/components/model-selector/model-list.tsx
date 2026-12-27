import type { ModelConfig } from "@niro/shared/models/types"
import {
  CheckIcon,
  MagnifyingGlassIcon,
  SlidersHorizontalIcon,
} from "@phosphor-icons/react"
import { position } from "@ui-sdk/core"
import {
  SelectContent,
  SelectEmpty,
  SelectInput,
  SelectItem,
  SelectItemIndicator,
  SelectList,
} from "@ui-sdk/react/select"
import { useSyncExternalStore } from "react"
import { MakerIcon } from "./maker-icon"
import { getAbilities, ModelDetails } from "./model-details"

type ModelListProps = {
  models: ModelConfig[]
  favoriteModels: string[]
  highlightedModel?: ModelConfig
  /** Shown when the catalog has nothing to list yet. */
  catalogMessage?: string
  triggerRef: React.RefObject<HTMLButtonElement | null>
  onManageModels: () => void
}

export function ModelList({
  models,
  favoriteModels,
  highlightedModel,
  catalogMessage,
  triggerRef,
  onManageModels,
}: ModelListProps): React.JSX.Element {
  const hasRoomForDetails = useHasRoomForDetails(triggerRef)
  const favorites = models.filter(({ id }) => favoriteModels.includes(id))
  const others = models.filter(({ id }) => !favoriteModels.includes(id))

  return (
    <SelectContent
      side="top"
      align="start"
      sideOffset={4}
      className="bg-popover text-popover-foreground origin-(--transform-origin) border shadow-md outline-hidden data-[presentation=popover]:h-[min(20rem,var(--available-height))] data-[presentation=popover]:w-80 data-[presentation=popover]:max-w-[calc(100vw-2rem)] data-[presentation=popover]:rounded-xl data-[presentation=popover]:transition-[opacity,scale] data-[presentation=popover]:duration-150 data-[presentation=popover]:data-ending-style:scale-95 data-[presentation=popover]:data-ending-style:opacity-0 data-[presentation=popover]:data-starting-style:scale-95 data-[presentation=popover]:data-starting-style:opacity-0 data-[presentation=sheet]:h-[70dvh] data-[presentation=sheet]:w-full data-[presentation=sheet]:rounded-t-2xl data-[presentation=sheet]:pb-[env(safe-area-inset-bottom)] motion-reduce:transition-none"
    >
      {({ open, presentation }) => {
        const hasDetails = hasRoomForDetails && presentation === "popover"
        const renderOption = (model: ModelConfig) => (
          <ModelOption
            key={model.id}
            model={model}
            hasAbilities={!hasDetails}
          />
        )

        return (
          <>
            <div className="flex h-full flex-col overflow-hidden rounded-[inherit]">
              <div className="relative shrink-0 border-b">
                <MagnifyingGlassIcon
                  className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                  aria-hidden
                />
                <SelectInput
                  aria-label="Search models"
                  placeholder="Search models…"
                  className="placeholder:text-muted-foreground h-11 w-full bg-transparent pr-3 pl-9 text-sm outline-hidden"
                />
              </div>
              <SelectEmpty className="text-center text-sm data-empty:p-6">
                {catalogMessage ?? (
                  <>
                    <p className="font-medium">No models found</p>
                    <p className="text-muted-foreground">
                      Try a different name or manage your models below.
                    </p>
                  </>
                )}
              </SelectEmpty>
              <SelectList className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
                {favorites.length > 0 && <ListHeading>Favorites</ListHeading>}
                {favorites.map(renderOption)}
                {favorites.length > 0 && others.length > 0 && (
                  <ListHeading>More models</ListHeading>
                )}
                {others.map(renderOption)}
              </SelectList>
              <button
                type="button"
                onClick={onManageModels}
                className="text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent flex h-8 w-full shrink-0 items-center gap-2 border-t px-3 text-left text-sm outline-hidden"
              >
                <SlidersHorizontalIcon className="size-4" aria-hidden />
                Manage models
              </button>
            </div>
            {open && hasDetails && highlightedModel && (
              <div
                ref={placeBesideList}
                className="bg-popover fixed max-h-(--available-height) w-72 overflow-y-auto rounded-xl border p-4 shadow-md data-[side=left]:invisible"
              >
                <ModelDetails model={highlightedModel} />
              </div>
            )}
          </>
        )
      }}
    </SelectContent>
  )
}

function ListHeading({ children }: { children: string }) {
  return (
    <div
      className="text-muted-foreground px-2.5 py-1.5 text-xs font-medium"
      aria-hidden
    >
      {children}
    </div>
  )
}

function ModelOption({
  model,
  hasAbilities,
}: {
  model: ModelConfig
  hasAbilities: boolean
}) {
  const abilities = getAbilities(model)
    .map(({ label }) => label)
    .join(" · ")
  const access = model.accessible ? "Included." : "Requires Premium or a key."

  return (
    <SelectItem
      value={model.id}
      label={model.name}
      aria-label={model.accessible ? model.name : `${model.name} Locked`}
      aria-description={abilities ? `${access} ${abilities}` : access}
      className="data-highlighted:bg-accent data-selected:not-data-highlighted:bg-accent/50 flex cursor-default items-center gap-2 rounded-lg p-2.5 text-sm outline-hidden select-none"
    >
      <MakerIcon makerId={model.baseProviderId} />
      <div className="min-w-0 flex-1">
        <div className="truncate">{model.name}</div>
        {hasAbilities && abilities && (
          <div className="text-muted-foreground text-xs">{abilities}</div>
        )}
      </div>
      {!model.accessible && (
        <span className="text-muted-foreground text-xs">Locked</span>
      )}
      <SelectItemIndicator>
        <CheckIcon className="size-4" aria-hidden />
      </SelectItemIndicator>
    </SelectItem>
  )
}

const DETAILS_MIN_WINDOW_WIDTH = 768
// The list (320) and the details (288), each followed by an 8 px gap.
const LIST_AND_DETAILS_WIDTH = 320 + 8 + 288 + 8

function useHasRoomForDetails(
  triggerRef: React.RefObject<HTMLButtonElement | null>
): boolean {
  return useSyncExternalStore(
    subscribeToResize,
    () => {
      const listLeft = triggerRef.current?.getBoundingClientRect().left ?? 0
      return (
        window.innerWidth >= DETAILS_MIN_WINDOW_WIDTH &&
        listLeft + LIST_AND_DETAILS_WIDTH <= window.innerWidth
      )
    },
    () => false
  )
}

function subscribeToResize(onResize: () => void): () => void {
  window.addEventListener("resize", onResize)
  return () => window.removeEventListener("resize", onResize)
}

// Opening the sidebar can use up the room on the right without a resize event.
// The panel then flips to the left, where its class hides it.
function placeBesideList(details: HTMLDivElement): () => void {
  return position(() => details.parentElement, details, {
    side: "right",
    align: "start",
    sideOffset: 8,
  })
}
