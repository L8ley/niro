import {
  getEnabledModels,
  parseOpenRouterCatalog,
  toModelConfig,
} from "@/lib/models/catalog"
import { NIRO_MODELS } from "@niro/shared/models/config"
import { afterEach, describe, expect, it, vi } from "vitest"

function createOpenRouterModel() {
  return {
    id: "openai/gpt-6-luna",
    name: "OpenAI: GPT-6 Luna",
    description: "A general-purpose model.",
    context_length: 1050000,
    pricing: { prompt: "0.0000001", completion: "0.0000005" },
    architecture: {
      input_modalities: ["text", "image", "audio"],
      output_modalities: ["text"],
    },
    supported_parameters: ["tools", "reasoning_effort"],
    expiration_date: null,
    endpoints: ["/api/v1/chat/completions"],
  }
}

describe("OpenRouter catalog", () => {
  it("converts upstream metadata into the model picker contract", () => {
    const [model] = parseOpenRouterCatalog({
      data: [{ ...createOpenRouterModel(), upstream_extension: true }],
    })
    if (!model) throw new Error("Expected the parsed model")

    expect(model).not.toHaveProperty("upstream_extension")
    expect(toModelConfig(model)).toMatchObject({
      id: "openrouter:openai/gpt-6-luna",
      name: "GPT-6 Luna",
      provider: "OpenRouter",
      providerId: "openrouter",
      baseProviderId: "openai",
      description: "A general-purpose model.",
      contextWindow: 1050000,
      inputCost: 0.1,
      outputCost: 0.5,
      priceUnit: "per 1M tokens",
      vision: true,
      audio: true,
      tools: true,
      reasoning: true,
    })
    expect(toModelConfig(model)).not.toHaveProperty("openSource")
  })

  it("does not infer capabilities from a provider or model name", () => {
    const [model] = parseOpenRouterCatalog({
      data: [
        {
          ...createOpenRouterModel(),
          id: "deepseek/example-reasoning-vision",
          name: "DeepSeek: Example Reasoning Vision",
          supported_parameters: [],
          architecture: {
            input_modalities: ["text"],
            output_modalities: ["text"],
          },
        },
      ],
    })
    if (!model) throw new Error("Expected the parsed model")

    expect(toModelConfig(model)).toMatchObject({
      vision: false,
      audio: false,
      tools: false,
      reasoning: false,
    })
  })

  it.each([
    ["google", "gemini"],
    ["anthropic", "claude"],
    ["x-ai", "xai"],
    ["moonshotai", "moonshot"],
  ])("maps %s models to the %s maker", (author, makerId) => {
    const [model] = parseOpenRouterCatalog({
      data: [{ ...createOpenRouterModel(), id: `${author}/example` }],
    })
    if (!model) throw new Error("Expected the parsed model")

    expect(toModelConfig(model)).toMatchObject({ baseProviderId: makerId })
  })

  it("preserves a model name without a provider prefix", () => {
    const [model] = parseOpenRouterCatalog({
      data: [{ ...createOpenRouterModel(), name: "Model with no prefix" }],
    })
    if (!model) throw new Error("Expected the parsed model")

    expect(toModelConfig(model).name).toBe("Model with no prefix")
  })

  it("converts small per-token prices without floating point display artifacts", () => {
    const [model] = parseOpenRouterCatalog({
      data: [
        {
          ...createOpenRouterModel(),
          pricing: { prompt: "0.0000000399", completion: "0.0000000784" },
        },
      ],
    })
    if (!model) throw new Error("Expected the parsed model")

    expect(toModelConfig(model).inputCost).toBe(0.0399)
    expect(toModelConfig(model).outputCost).toBe(0.0784)
  })

  it.each(["", "NaN", "Infinity", "-0.01", "not-a-price"])(
    "rejects an invalid upstream token price %j",
    (price) => {
      expect(() =>
        parseOpenRouterCatalog({
          data: [
            {
              ...createOpenRouterModel(),
              pricing: { prompt: price, completion: "0" },
            },
          ],
        })
      ).toThrow()
    }
  )

  it.each([
    [
      "non-positive context limit",
      { ...createOpenRouterModel(), context_length: 0 },
    ],
    [
      "fractional context limit",
      { ...createOpenRouterModel(), context_length: 0.5 },
    ],
    ["missing price", { ...createOpenRouterModel(), pricing: { prompt: "0" } }],
    [
      "malformed expiration",
      { ...createOpenRouterModel(), expiration_date: "soon" },
    ],
    ["empty model ID", { ...createOpenRouterModel(), id: "" }],
  ])("rejects %s", (_description, model) => {
    expect(() => parseOpenRouterCatalog({ data: [model] })).toThrow()
  })

  it.each([undefined, null, {}, { data: [] }, { data: "models" }])(
    "rejects an unusable catalog %j",
    (payload) => {
      expect(() => parseOpenRouterCatalog(payload)).toThrow()
    }
  )

  it("rejects duplicate IDs instead of accepting ambiguous metadata", () => {
    expect(() =>
      parseOpenRouterCatalog({
        data: [createOpenRouterModel(), createOpenRouterModel()],
      })
    ).toThrow()
  })
})

describe("enabled catalog models", () => {
  afterEach(() => vi.useRealTimers())

  function configuredModels() {
    return NIRO_MODELS.map((policy) => ({
      ...createOpenRouterModel(),
      id: policy.id.slice("openrouter:".length),
    }))
  }

  it("returns only enabled models in Niro's configured order", () => {
    const catalog = parseOpenRouterCatalog({
      data: [
        ...configuredModels().reverse(),
        {
          ...createOpenRouterModel(),
          id: "unconfigured/free-model",
          pricing: { prompt: "0", completion: "0" },
        },
      ],
    })

    expect(getEnabledModels(catalog).map((model) => model.id)).toEqual(
      NIRO_MODELS.map((policy) => policy.id)
    )
  })

  it("uses Niro's recommendations instead of upstream metadata", () => {
    const catalog = parseOpenRouterCatalog({ data: configuredModels() })

    expect(
      getEnabledModels(catalog).map((model) => [model.id, model.recommended])
    ).toEqual(
      NIRO_MODELS.map((policy) => [policy.id, Boolean(policy.recommended)])
    )
  })

  it("removes an expired model at midnight UTC without refreshing the cached catalog", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-11-19T23:59:59.000Z"))
    const model = configuredModels()[0]
    const catalog = parseOpenRouterCatalog({
      data: [{ ...model, expiration_date: "2026-11-20" }],
    })

    expect(getEnabledModels(catalog)).toHaveLength(1)

    vi.setSystemTime(new Date("2026-11-20T00:00:00.000Z"))

    expect(getEnabledModels(catalog)).toEqual([])
  })

  it("excludes models that cannot serve text chat completions", () => {
    const models = configuredModels()
    const catalog = parseOpenRouterCatalog({
      data: [
        {
          ...models[0],
          architecture: {
            input_modalities: ["text"],
            output_modalities: ["image"],
          },
        },
        { ...models[1], endpoints: ["/api/v1/embeddings"] },
        models[2],
      ],
    })

    expect(getEnabledModels(catalog).map((model) => model.id)).toEqual([
      NIRO_MODELS[2].id,
    ])
  })

  it("omits models missing from the current upstream catalog", () => {
    const catalog = parseOpenRouterCatalog({ data: [configuredModels()[0]] })

    expect(getEnabledModels(catalog).map((model) => model.id)).toEqual([
      NIRO_MODELS[0].id,
    ])
  })
})
