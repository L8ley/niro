import { filterAndSortModels } from "@/lib/model-store/utils"
import { FREE_MODELS_IDS } from "@niro/shared/models/config"
import type { ModelConfig } from "@niro/shared/models/types"
import { describe, expect, it } from "vitest"

const [firstFreeModelId, secondFreeModelId] = FREE_MODELS_IDS
if (!firstFreeModelId || !secondFreeModelId) {
  throw new Error("Model sorting tests need two configured free-tier models")
}

function createModel(id: string, name: string): ModelConfig {
  return {
    id,
    name,
    provider: "OpenRouter",
    providerId: "openrouter",
    baseProviderId: "openrouter",
  }
}

const models: ModelConfig[] = [
  createModel("openrouter:openai/gpt-4", "GPT-4"),
  createModel("openrouter:anthropic/claude-3", "Claude 3"),
  createModel(firstFreeModelId, "First free model"),
  createModel(secondFreeModelId, "Second free model"),
]

const noHidden = () => false

describe("filterAndSortModels", () => {
  describe("favorites", () => {
    it("returns only favorite models in order when favorites exist", () => {
      const favorites = [
        "openrouter:anthropic/claude-3",
        "openrouter:openai/gpt-4",
      ]
      const result = filterAndSortModels(models, favorites, "", noHidden)

      expect(result.map((m) => m.id)).toEqual(favorites)
    })

    it("returns all models when no favorites", () => {
      const result = filterAndSortModels(models, [], "", noHidden)
      expect(result).toHaveLength(4)
    })

    it("shows available models when all saved favorites have retired", () => {
      const result = filterAndSortModels(
        models,
        ["retired-model"],
        "",
        noHidden
      )

      expect(result).toHaveLength(models.length)
    })

    it("shows visible models when all favorites are hidden", () => {
      const hiddenId = models[0].id
      const result = filterAndSortModels(
        models,
        [hiddenId],
        "",
        (id) => id === hiddenId
      )

      expect(result).toHaveLength(models.length - 1)
      expect(result.map((model) => model.id)).not.toContain(hiddenId)
    })

    it("ignores missing favorites when preserving the available favorites' order", () => {
      const favorites = [models[1].id, "retired-model", models[0].id]
      const result = filterAndSortModels(models, favorites, "", noHidden)

      expect(result.map((model) => model.id)).toEqual([
        models[1].id,
        models[0].id,
      ])
    })
  })

  describe("search", () => {
    it("filters by model name case-insensitively", () => {
      const result = filterAndSortModels(models, [], "gpt", noHidden)

      expect(result).toHaveLength(1)
      expect(result[0].name).toBe("GPT-4")
    })

    it("returns empty array when no matches", () => {
      expect(filterAndSortModels(models, [], "nonexistent", noHidden)).toEqual(
        []
      )
    })

    it("combines with favorites filter", () => {
      const favorites = [
        "openrouter:openai/gpt-4",
        "openrouter:anthropic/claude-3",
      ]
      const result = filterAndSortModels(models, favorites, "gpt", noHidden)

      expect(result).toHaveLength(1)
      expect(result[0].name).toBe("GPT-4")
    })
  })

  describe("hidden models", () => {
    it("excludes hidden models even if they are favorites", () => {
      const favorites = [
        "openrouter:openai/gpt-4",
        "openrouter:anthropic/claude-3",
      ]
      const isHidden = (id: string) => id === "openrouter:openai/gpt-4"
      const result = filterAndSortModels(models, favorites, "", isHidden)

      expect(result).toHaveLength(1)
      expect(result[0].id).toBe("openrouter:anthropic/claude-3")
    })
  })

  describe("sorting", () => {
    it("sorts free models first when no favorites", () => {
      const result = filterAndSortModels(models, [], "", noHidden)
      const freeModelIds = [firstFreeModelId, secondFreeModelId]

      expect(result.slice(0, 2).map((m) => m.id)).toEqual(
        expect.arrayContaining(freeModelIds)
      )
    })

    it("puts recommendations first within the free and paid groups", () => {
      const candidates: ModelConfig[] = [
        createModel("paid", "Paid model"),
        {
          ...createModel("paid-recommended", "Recommended paid"),
          recommended: true,
        },
        createModel(firstFreeModelId, "Free model"),
        {
          ...createModel(secondFreeModelId, "Recommended free"),
          recommended: true,
        },
      ]

      const result = filterAndSortModels(candidates, [], "", noHidden)

      expect(result.map((model) => model.id)).toEqual([
        secondFreeModelId,
        firstFreeModelId,
        "paid-recommended",
        "paid",
      ])
    })
  })

  it("searches outside favorites while respecting hidden models", () => {
    const result = filterAndSortModels(
      models,
      [models[0].id],
      "free",
      (id) => id === firstFreeModelId
    )
    expect(result.map((m) => m.id)).toEqual([secondFreeModelId])
  })

  it("handles empty models array", () => {
    expect(filterAndSortModels([], ["some-id"], "query", noHidden)).toEqual([])
  })
})
