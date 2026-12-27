import "server-only"
import {
  MODEL_CATALOG_REVALIDATE_SECONDS,
  NIRO_MODELS,
} from "@niro/shared/models/config"
import type { ModelConfig } from "@niro/shared/models/types"
import { unstable_cache } from "next/cache"
import { z } from "zod"
import {
  getEnabledModels,
  MODEL_CATALOG_TIMEOUT_MS,
  OPENROUTER_MODELS_URL,
  parseOpenRouterCatalog,
} from "./catalog"

const catalogEnvelopeSchema = z.object({
  data: z.array(z.looseObject({ id: z.string() })).min(1),
})

export const getOpenRouterCatalog = unstable_cache(
  async () => {
    const response = await fetch(OPENROUTER_MODELS_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(MODEL_CATALOG_TIMEOUT_MS),
    })
    if (!response.ok) {
      throw new Error(`OpenRouter catalog request failed: ${response.status}`)
    }

    const payload = catalogEnvelopeSchema.parse(await response.json())
    const enabledIds = new Set(NIRO_MODELS.map((model) => model.id))

    // Router entries use variable pricing; only concrete, enabled models need validation.
    return parseOpenRouterCatalog({
      data: payload.data.filter((model) =>
        enabledIds.has(`openrouter:${model.id}`)
      ),
    })
  },
  ["openrouter-model-catalog", ...NIRO_MODELS.map((model) => model.id)],
  { revalidate: MODEL_CATALOG_REVALIDATE_SECONDS }
)

export async function getModels(): Promise<ModelConfig[]> {
  return getEnabledModels(await getOpenRouterCatalog())
}

export async function getModelInfo(
  modelId: string
): Promise<ModelConfig | undefined> {
  if (!NIRO_MODELS.some((model) => model.id === modelId)) return undefined
  return (await getModels()).find((model) => model.id === modelId)
}
