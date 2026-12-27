"use client"

import { MakerIcon } from "@/app/components/model-selector/maker-icon"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useModelCatalog } from "@/lib/model-store/provider"
import { PROVIDERS } from "@/lib/providers"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { useUser } from "@/lib/user-store/provider"
import type { ModelConfig } from "@niro/shared/models/types"
import {
  DotsSixVerticalIcon,
  MinusIcon,
  PlusIcon,
  StarIcon,
} from "@phosphor-icons/react"
import { m, Reorder } from "motion/react"
import { useState, type ReactNode } from "react"

const makerNames = new Map(PROVIDERS.map(({ id, name }) => [id, name]))

function ProviderChip({ children }: { children: ReactNode }) {
  return (
    <span className="bg-muted text-muted-foreground shrink-0 rounded px-1.5 py-0.5 text-xs">
      {children}
    </span>
  )
}

function reorderFavorites(favoriteIds: string[], listedOrder: string[]) {
  const movedIds = listedOrder.filter((id) => favoriteIds.includes(id))
  let nextMoved = 0
  return favoriteIds.map((id) =>
    movedIds.includes(id) ? movedIds[nextMoved++] : id
  )
}

function FavoriteModels({ favorites }: { favorites: ModelConfig[] }) {
  const { updateFavoriteModels } = useUser()
  const isLastFavorite = favorites.length === 1

  return (
    <section>
      <h4 className="mb-3 text-sm font-medium">
        Your favorites ({favorites.length})
      </h4>
      {favorites.length === 0 ? (
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-muted-foreground flex h-32 flex-col items-center justify-center rounded-lg border-2 border-dashed text-center"
        >
          <StarIcon aria-hidden className="mb-2 size-8 opacity-50" />
          <p className="text-sm">No favorite models yet</p>
          <p className="text-xs">Add one from the list below</p>
        </m.div>
      ) : (
        <Reorder.Group
          axis="y"
          values={favorites.map((model) => model.id)}
          onReorder={(listedOrder) =>
            updateFavoriteModels(
              (ids) => reorderFavorites(ids, listedOrder),
              "debounced"
            )
          }
          className="space-y-2"
        >
          {favorites.map((model) => (
            <Reorder.Item
              key={model.id}
              value={model.id}
              className="group bg-popover flex items-center gap-3 rounded-lg border p-3"
            >
              <DotsSixVerticalIcon
                aria-hidden
                className="text-muted-foreground size-4 shrink-0 cursor-grab opacity-60 transition-opacity group-hover:opacity-100 active:cursor-grabbing"
              />
              <MakerIcon makerId={model.baseProviderId} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium">{model.name}</span>
                  <ProviderChip>{model.provider}</ProviderChip>
                </div>
                {model.description && (
                  <p className="text-muted-foreground truncate text-xs">
                    {model.description}
                  </p>
                )}
              </div>
              <div className="opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                <Button
                  variant="outline"
                  size="icon"
                  className="size-auto p-1"
                  title={
                    isLastFavorite
                      ? "You need at least one favorite"
                      : "Remove from favorites"
                  }
                  disabled={isLastFavorite}
                  onClick={() =>
                    updateFavoriteModels((ids) =>
                      ids.filter((id) => id !== model.id)
                    )
                  }
                >
                  <MinusIcon aria-hidden />
                </Button>
              </div>
            </Reorder.Item>
          ))}
        </Reorder.Group>
      )}
    </section>
  )
}

function AvailableModels({ models }: { models: ModelConfig[] }) {
  const { updateFavoriteModels } = useUser()
  const [search, setSearch] = useState("")
  const query = search.trim()
  const matches = models.filter((model) =>
    model.name.toLowerCase().includes(query.toLowerCase())
  )
  const makerIds = new Set(matches.map((model) => model.baseProviderId))
  const groups = [...makerIds].map((makerId) => ({
    makerId,
    models: matches.filter((model) => model.baseProviderId === makerId),
  }))

  return (
    <section className="space-y-6">
      <div>
        <h4 className="text-sm font-medium">Available models</h4>
        <p className="text-muted-foreground text-sm">
          Pick a model to add it to your favorites.
        </p>
      </div>
      <Input
        aria-label="Search models"
        placeholder="Search models…"
        autoComplete="off"
        value={search}
        onValueChange={setSearch}
      />
      {groups.length === 0 ? (
        <p className="text-muted-foreground py-8 text-center text-sm">
          {query
            ? `No models match "${query}".`
            : "There are no more models to add."}
        </p>
      ) : (
        <div className="space-y-6 pb-6">
          {groups.map(({ makerId, models }) => (
            <div key={makerId}>
              <div className="mb-3 flex items-center gap-2">
                <MakerIcon makerId={makerId} />
                <h4 className="font-medium">
                  {makerNames.get(makerId) ?? makerId}
                </h4>
                <span className="text-muted-foreground text-sm">
                  ({models.length} {models.length === 1 ? "model" : "models"})
                </span>
              </div>
              <ul className="space-y-2 pl-7">
                {models.map((model) => (
                  <m.li
                    key={model.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    className="flex items-center justify-between gap-3 py-1"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm">{model.name}</span>
                        <ProviderChip>via {model.provider}</ProviderChip>
                      </div>
                      {model.description && (
                        <p className="text-muted-foreground text-xs">
                          {model.description}
                        </p>
                      )}
                    </div>
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-auto p-1"
                      title="Add to favorites"
                      onClick={() =>
                        updateFavoriteModels((ids) =>
                          ids.includes(model.id) ? ids : [...ids, model.id]
                        )
                      }
                    >
                      <PlusIcon aria-hidden />
                    </Button>
                  </m.li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export function ModelsSettings(): React.JSX.Element {
  const { models, catalogStatus, favoriteModels, refreshAll } =
    useModelCatalog()
  const { isModelHidden } = useUserPreferences()

  if (catalogStatus === "loading")
    return (
      <p
        role="status"
        aria-label="Model catalog"
        className="text-muted-foreground text-sm"
      >
        Loading models…
      </p>
    )

  if (catalogStatus === "error")
    return (
      <div className="space-y-3 rounded-xl border p-4">
        <p role="alert" className="text-sm">
          Couldn&apos;t load models.
        </p>
        <Button variant="outline" size="sm" onClick={() => refreshAll()}>
          Try again
        </Button>
      </div>
    )

  const visibleModels = models.filter((model) => !isModelHidden(model.id))
  const favorites = favoriteModels.flatMap(
    (id) => visibleModels.find((model) => model.id === id) ?? []
  )

  return (
    <div className="space-y-6">
      <div>
        <h3 className="mb-2 text-lg font-medium">Models</h3>
        <p className="text-muted-foreground text-sm">
          Choose the models in your picker and put them in order.
        </p>
      </div>
      <FavoriteModels favorites={favorites} />
      <AvailableModels
        models={visibleModels.filter(
          (model) => !favoriteModels.includes(model.id)
        )}
      />
    </div>
  )
}
