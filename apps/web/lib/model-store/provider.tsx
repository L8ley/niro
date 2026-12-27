"use client"

import { FREE_MODELS_IDS } from "@/lib/config"
import { fetchClient } from "@/lib/fetch"
import { getEnabledModels, parseOpenRouterCatalog } from "@/lib/models/catalog"
import { useUser } from "@/lib/user-store/provider"
import { MODEL_CATALOG_REVALIDATE_SECONDS } from "@niro/shared/models/config"
import type { ModelConfig } from "@niro/shared/models/types"
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query"
import { createContext, use, useCallback, useMemo, type ReactNode } from "react"
import { z } from "zod"

const keyStatusSchema = z.object({ openrouter: z.boolean() })
type KeyStatus = z.infer<typeof keyStatusSchema>

type ModelCatalog = {
  models: ModelConfig[]
  catalogStatus: "loading" | "error" | "ready"
  userKeyStatus: KeyStatus
  favoriteModels: string[]
  refreshAll: () => Promise<void>
}

const MODELS_QUERY_KEY = ["models"]
const KEY_STATUS_QUERY_KEY = "user-key-status"
const CATALOG_FRESH_MS = MODEL_CATALOG_REVALIDATE_SECONDS * 1000
const KEY_STATUS_FRESH_MS = 5 * 60 * 1000
const NO_SAVED_KEY: KeyStatus = { openrouter: false }

const ModelCatalogContext = createContext<ModelCatalog | null>(null)

async function fetchJson(path: string): Promise<unknown> {
  const response = await fetchClient(path)
  if (!response.ok) throw new Error(`${path} answered ${response.status}`)
  return response.json()
}

async function fetchModels(): Promise<ModelConfig[]> {
  return getEnabledModels(
    parseOpenRouterCatalog(await fetchJson("/api/models"))
  )
}

async function fetchKeyStatus(): Promise<KeyStatus> {
  return keyStatusSchema.parse(await fetchJson("/api/user-key-status"))
}

export function ModelProvider({
  children,
}: {
  children: ReactNode
}): React.JSX.Element {
  const queryClient = useQueryClient()
  const { user, refreshUser } = useUser()

  const { data: enabledModels, isError: hasCatalogFailed } = useQuery({
    queryKey: MODELS_QUERY_KEY,
    queryFn: fetchModels,
    staleTime: CATALOG_FRESH_MS,
    refetchInterval: CATALOG_FRESH_MS,
  })
  const { data: userKeyStatus = NO_SAVED_KEY } = useQuery({
    queryKey: [KEY_STATUS_QUERY_KEY, user?.id],
    queryFn: user ? fetchKeyStatus : skipToken,
    staleTime: KEY_STATUS_FRESH_MS,
  })

  const refreshAll = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: MODELS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: [KEY_STATUS_QUERY_KEY] }),
      refreshUser(),
    ])
  }, [queryClient, refreshUser])

  const hasFullAccess = Boolean(user?.premium) || userKeyStatus.openrouter
  const models = useMemo(
    () =>
      (enabledModels ?? []).map((model) => ({
        ...model,
        accessible: hasFullAccess || FREE_MODELS_IDS.includes(model.id),
      })),
    [enabledModels, hasFullAccess]
  )

  const savedFavorites = user?.favorite_models
  const catalog = useMemo<ModelCatalog>(
    () => ({
      models,
      catalogStatus: enabledModels
        ? "ready"
        : hasCatalogFailed
          ? "error"
          : "loading",
      userKeyStatus,
      favoriteModels: savedFavorites ?? [],
      refreshAll,
    }),
    [
      enabledModels,
      hasCatalogFailed,
      models,
      refreshAll,
      savedFavorites,
      userKeyStatus,
    ]
  )

  return (
    <ModelCatalogContext.Provider value={catalog}>
      {children}
    </ModelCatalogContext.Provider>
  )
}

export function useModelCatalog(): ModelCatalog {
  const catalog = use(ModelCatalogContext)
  if (!catalog)
    throw new Error("useModelCatalog needs a ModelProvider above it")
  return catalog
}
