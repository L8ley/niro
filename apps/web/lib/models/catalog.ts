import { NIRO_MODELS } from "@niro/shared/models/config"
import type { ModelConfig } from "@niro/shared/models/types"
import { z } from "zod"

const PRICE_PER_MILLION_EXPONENT = 6
export const OPENROUTER_MODELS_URL = "https://openrouter.ai/api/v1/models"
export const MODEL_CATALOG_TIMEOUT_MS = 10_000
const CHAT_COMPLETIONS_ENDPOINT = "/api/v1/chat/completions"
const tokenPriceSchema = z
  .string()
  .regex(/^\d+(\.\d+)?([eE][+-]?\d+)?$/)
  .refine((price) => Number.isFinite(pricePerMillion(price)))

export const openRouterModelSchema = z.object({
  id: z.string().regex(/^[^/\s]+\/[^\s]+$/),
  name: z.string().min(1),
  description: z.string().optional(),
  context_length: z.number().int().positive(),
  pricing: z.object({
    prompt: tokenPriceSchema,
    completion: tokenPriceSchema,
  }),
  architecture: z.object({
    input_modalities: z.array(z.string()),
    output_modalities: z.array(z.string()),
  }),
  supported_parameters: z.array(z.string()),
  expiration_date: z.iso.date().nullable().optional(),
  endpoints: z.array(z.string()).optional(),
})

const openRouterCatalogSchema = z
  .object({ data: z.array(openRouterModelSchema).min(1) })
  .refine(
    ({ data }) => new Set(data.map((model) => model.id)).size === data.length,
    {
      message: "OpenRouter returned duplicate model IDs",
    }
  )

type OpenRouterModel = z.infer<typeof openRouterModelSchema>

const MAKER_IDS: Record<string, string> = {
  anthropic: "claude",
  google: "gemini",
  "x-ai": "xai",
  moonshotai: "moonshot",
}

export function parseOpenRouterCatalog(payload: unknown): OpenRouterModel[] {
  return openRouterCatalogSchema.parse(payload).data
}

export function getEnabledModels(catalog: OpenRouterModel[]): ModelConfig[] {
  const today = new Date().toISOString().slice(0, 10)
  const availableModels = new Map(
    catalog
      .filter(
        (model) =>
          model.architecture.output_modalities.includes("text") &&
          (!model.endpoints ||
            model.endpoints.includes(CHAT_COMPLETIONS_ENDPOINT)) &&
          (!model.expiration_date || model.expiration_date > today)
      )
      .map((model) => [`openrouter:${model.id}`, model])
  )

  return NIRO_MODELS.flatMap((policy) => {
    const model = availableModels.get(policy.id)
    return model
      ? [{ ...toModelConfig(model), recommended: !!policy.recommended }]
      : []
  })
}

export function toModelConfig(model: OpenRouterModel): ModelConfig {
  const author = model.id.split("/")[0]

  return {
    id: `openrouter:${model.id}`,
    name: model.name.replace(/^[^:]+:\s*/, ""),
    provider: "OpenRouter",
    providerId: "openrouter",
    baseProviderId: MAKER_IDS[author] ?? author,
    description: model.description,
    contextWindow: model.context_length,
    inputCost: pricePerMillion(model.pricing.prompt),
    outputCost: pricePerMillion(model.pricing.completion),
    priceUnit: "per 1M tokens",
    vision: model.architecture.input_modalities.includes("image"),
    audio: model.architecture.input_modalities.includes("audio"),
    tools: model.supported_parameters.includes("tools"),
    reasoning: model.supported_parameters.some((parameter) =>
      ["reasoning", "reasoning_effort"].includes(parameter)
    ),
    apiDocs: "https://openrouter.ai/docs/api-reference/chat-completion",
    modelPage: `https://openrouter.ai/${model.id}`,
  }
}

export function pricePerMillion(price: string): number {
  const [amount, exponent = "0"] = price.toLowerCase().split("e")
  return Number(`${amount}e${Number(exponent) + PRICE_PER_MILLION_EXPONENT}`)
}
