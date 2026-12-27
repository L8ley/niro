import { parseOpenRouterCatalog } from "@/lib/models/catalog"
import {
  checkModelCatalog,
  createCatalogBaseline,
  parseCatalogBaseline,
} from "@/lib/models/catalog-check"
import { MODEL_DEFAULT, NIRO_MODELS } from "@niro/shared/models/config"
import { describe, expect, it } from "vitest"

const NOW = new Date("2026-11-16T23:59:59.000Z")
const defaultId = MODEL_DEFAULT.slice("openrouter:".length)

function createModel(
  id: string
): ReturnType<typeof parseOpenRouterCatalog>[number] {
  return {
    id,
    name: `Provider: ${id}`,
    context_length: 1050000,
    pricing: { prompt: "0.0000001", completion: "0.0000005" },
    architecture: {
      input_modalities: ["text", "image"],
      output_modalities: ["text"],
    },
    supported_parameters: ["tools", "reasoning"],
    expiration_date: null,
    endpoints: ["/api/v1/chat/completions"],
  }
}

function configuredModels() {
  return NIRO_MODELS.map((policy) =>
    createModel(policy.id.slice("openrouter:".length))
  )
}

function reviewedBaseline(models = configuredModels()) {
  const enabledIds = new Set(
    NIRO_MODELS.map((policy) => policy.id.slice("openrouter:".length))
  )
  return {
    modelIds: models.map((model) => model.id),
    prices: models
      .filter((model) => enabledIds.has(model.id))
      .map(({ id, pricing }) => ({ id, pricing })),
  }
}

describe("reviewed catalog baseline", () => {
  it("keeps discovery IDs separate from prices for Niro's enabled models", () => {
    const extraModel = createModel("openai/not-enabled-yet")
    const baseline = createCatalogBaseline(
      { data: [...configuredModels(), extraModel] },
      NOW
    )

    expect(baseline.modelIds).toContain(extraModel.id)
    expect(baseline.prices.map((model) => model.id).sort()).toEqual(
      NIRO_MODELS.map((policy) => policy.id.slice("openrouter:".length)).sort()
    )
    expect(baseline.prices).not.toContainEqual(
      expect.objectContaining({ id: extraModel.id })
    )
  })

  it.each([
    [
      "duplicate discovery IDs",
      { ...reviewedBaseline(), modelIds: [defaultId, defaultId] },
    ],
    [
      "duplicate price entries",
      {
        ...reviewedBaseline(),
        prices: [reviewedBaseline().prices[0], reviewedBaseline().prices[0]],
      },
    ],
    [
      "negative price",
      {
        ...reviewedBaseline(),
        prices: [{ id: defaultId, pricing: { prompt: "-1", completion: "0" } }],
      },
    ],
    [
      "non-numeric price",
      {
        ...reviewedBaseline(),
        prices: [
          { id: defaultId, pricing: { prompt: "unknown", completion: "0" } },
        ],
      },
    ],
    [
      "malformed model ID",
      { ...reviewedBaseline(), modelIds: ["missing-author"] },
    ],
    ["missing fields", {}],
  ])("rejects %s", (_description, baseline) => {
    expect(() => parseCatalogBaseline(baseline)).toThrow()
  })

  it.each(["missing", "expired", "non-chat"])(
    "refuses to accept a baseline with a %s enabled model",
    (unavailability) => {
      const models = configuredModels().flatMap((model) => {
        if (model.id !== defaultId) return [model]
        if (unavailability === "missing") return []
        if (unavailability === "expired")
          return [{ ...model, expiration_date: "2026-11-16" }]
        return [{ ...model, endpoints: ["/api/v1/embeddings"] }]
      })

      expect(() => createCatalogBaseline({ data: models }, NOW)).toThrow()
    }
  )
})

describe("daily catalog findings", () => {
  it("reports no findings for a reviewed and available catalog", () => {
    const report = checkModelCatalog(
      { data: configuredModels() },
      reviewedBaseline(),
      NOW
    )

    expect(report.hasFindings).toBe(false)
    expect(report.markdown.length).toBeGreaterThan(0)
  })

  it("flags new eligible models from providers Niro already offers", () => {
    const report = checkModelCatalog(
      {
        data: [...configuredModels(), createModel("openai/new-release")],
      },
      reviewedBaseline(),
      NOW
    )

    expect(report.hasFindings).toBe(true)
    expect(report.markdown).toContain("openai/new-release")
    expect(report.markdown).toMatch(/new/i)
  })

  it("ignores aliases, variants, unrelated providers, and non-chat discovery entries", () => {
    const report = checkModelCatalog(
      {
        data: [
          ...configuredModels(),
          createModel("~openai/sol-latest"),
          createModel("openai/new-model:free"),
          createModel("unrelated/new-model"),
          {
            ...createModel("openai/image-model"),
            architecture: {
              input_modalities: ["text"],
              output_modalities: ["image"],
            },
          },
          {
            ...createModel("openai/embedding-model"),
            endpoints: ["/api/v1/embeddings"],
          },
          {
            id: "openrouter/auto",
            pricing: { prompt: "-1", completion: "-1" },
          },
        ],
      },
      reviewedBaseline(),
      NOW
    )

    expect(report.hasFindings).toBe(false)
  })

  it("still checks a variant when Niro explicitly enables it", () => {
    const previousPolicyLength = NIRO_MODELS.length
    const variantId = "openai/explicitly-enabled:free"
    NIRO_MODELS.push({ id: `openrouter:${variantId}`, free: true })
    try {
      const models = configuredModels()
      const baseline = reviewedBaseline(models)
      expect(
        checkModelCatalog({ data: models }, baseline, NOW).hasFindings
      ).toBe(false)

      const report = checkModelCatalog(
        {
          data: models.filter((model) => model.id !== variantId),
        },
        baseline,
        NOW
      )

      expect(report.hasFindings).toBe(true)
      expect(report.markdown).toContain(variantId)
    } finally {
      NIRO_MODELS.splice(previousPolicyLength)
    }
  })

  it("does not flag the removal of a model Niro never enabled", () => {
    const baseline = reviewedBaseline([
      ...configuredModels(),
      createModel("openai/older-unconfigured"),
    ])

    expect(
      checkModelCatalog({ data: configuredModels() }, baseline, NOW).hasFindings
    ).toBe(false)
  })

  it.each(["missing", "expired", "non-chat", "non-text"])(
    "flags a %s enabled model and its Niro roles",
    (unavailability) => {
      const models = configuredModels().flatMap((model) => {
        if (model.id !== defaultId) return [model]
        if (unavailability === "missing") return []
        if (unavailability === "expired")
          return [{ ...model, expiration_date: "2026-11-16" }]
        if (unavailability === "non-chat")
          return [{ ...model, endpoints: ["/api/v1/embeddings"] }]
        return [
          {
            ...model,
            architecture: {
              input_modalities: ["text"],
              output_modalities: ["image"],
            },
          },
        ]
      })
      const report = checkModelCatalog(
        { data: models },
        reviewedBaseline(),
        NOW
      )

      expect(report.hasFindings).toBe(true)
      expect(report.markdown).toContain(defaultId)
      expect(report.markdown).toMatch(/default/i)
      expect(report.markdown).toMatch(/free/i)
      expect(report.markdown).toMatch(/recommend/i)
    }
  )

  it("warns at the 30-day UTC boundary without warning a day early", () => {
    const models = configuredModels().map((model) =>
      model.id === defaultId
        ? { ...model, expiration_date: "2026-12-17" }
        : model
    )

    expect(
      checkModelCatalog({ data: models }, reviewedBaseline(), NOW).hasFindings
    ).toBe(false)
    const nextDay = new Date("2026-11-17T00:00:00.000Z")
    const report = checkModelCatalog(
      { data: models },
      reviewedBaseline(),
      nextDay
    )

    expect(report.hasFindings).toBe(true)
    expect(report.markdown).toContain("2026-12-17")
    expect(report.markdown).toContain(defaultId)
  })

  it.each(["prompt", "completion"])("reports an increased %s rate", (rate) => {
    const models = configuredModels().map((model) =>
      model.id === defaultId
        ? { ...model, pricing: { ...model.pricing, [rate]: "0.000001" } }
        : model
    )
    const report = checkModelCatalog({ data: models }, reviewedBaseline(), NOW)

    expect(report.hasFindings).toBe(true)
    expect(report.markdown).toContain(defaultId)
    expect(report.markdown).toMatch(/price|cost|rate/i)
    expect(report.markdown).toMatch(/free/i)
    expect(report.markdown).toMatch(/1M|million/i)
  })

  it("reports zero-to-paid prices without an infinite percentage", () => {
    const baseline = reviewedBaseline()
    baseline.prices = baseline.prices.map((model) =>
      model.id === defaultId
        ? { ...model, pricing: { prompt: "0", completion: "0" } }
        : model
    )
    const report = checkModelCatalog(
      { data: configuredModels() },
      baseline,
      NOW
    )

    expect(report.hasFindings).toBe(true)
    expect(report.markdown).toContain(defaultId)
    expect(report.markdown).not.toMatch(/Infinity|NaN/)
  })

  it("does not flag lower prices or numerically identical rate strings", () => {
    const models = configuredModels().map((model) => ({
      ...model,
      pricing: { prompt: "1e-7", completion: "0.0000004" },
    }))

    expect(
      checkModelCatalog({ data: models }, reviewedBaseline(), NOW).hasFindings
    ).toBe(false)
  })

  it("requires a reviewed price for a newly enabled model", () => {
    const baseline = reviewedBaseline()
    baseline.prices = baseline.prices.filter((model) => model.id !== defaultId)
    const report = checkModelCatalog(
      { data: configuredModels() },
      baseline,
      NOW
    )

    expect(report.hasFindings).toBe(true)
    expect(report.markdown).toContain(defaultId)
    expect(report.markdown).toMatch(/baseline|review/i)
  })

  it("preserves findings across daily runs until the reviewed baseline changes", () => {
    const payload = {
      data: [...configuredModels(), createModel("openai/new-release")],
    }
    const baseline = reviewedBaseline()
    const initial = checkModelCatalog(payload, baseline, NOW)
    const nextDay = checkModelCatalog(
      payload,
      baseline,
      new Date("2026-11-17T10:00:00Z")
    )

    expect(nextDay).toEqual(initial)
    expect(
      checkModelCatalog(payload, createCatalogBaseline(payload, NOW), NOW)
        .hasFindings
    ).toBe(false)
  })

  it("keeps the report stable when upstream ordering changes", () => {
    const models = [
      ...configuredModels(),
      createModel("openai/new-b"),
      createModel("openai/new-a"),
    ]
    const baseline = reviewedBaseline()

    expect(
      checkModelCatalog({ data: [...models].reverse() }, baseline, NOW)
    ).toEqual(checkModelCatalog({ data: models }, baseline, NOW))
  })

  it("does not emit upstream HTML or mentions into a GitHub issue", () => {
    const report = checkModelCatalog(
      {
        data: [
          ...configuredModels(),
          {
            ...createModel("openai/new-release"),
            name: "<img src=x>\n@everyone `model`",
          },
        ],
      },
      reviewedBaseline(),
      NOW
    )

    expect(report.hasFindings).toBe(true)
    expect(report.markdown).not.toContain("<img")
    expect(report.markdown).not.toContain("@everyone")
  })

  it("propagates malformed relevant data instead of reporting a healthy catalog", () => {
    const models = configuredModels().map((model) =>
      model.id === defaultId
        ? { ...model, pricing: { prompt: "invalid", completion: "0" } }
        : model
    )

    expect(() =>
      checkModelCatalog({ data: models }, reviewedBaseline(), NOW)
    ).toThrow()
    expect(() =>
      checkModelCatalog({ data: configuredModels() }, {}, NOW)
    ).toThrow()
  })
})
