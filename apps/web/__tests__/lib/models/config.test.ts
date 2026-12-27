import {
  DEFAULT_FAVORITE_MODELS,
  FREE_MODELS_IDS,
  MODEL_DEFAULT,
  NIRO_MODELS,
  TITLE_MODEL,
} from "@niro/shared/models/config"
import { describe, expect, it } from "vitest"

describe("Niro model policy", () => {
  it("enables each OpenRouter ID once", () => {
    const ids = NIRO_MODELS.map((model) => model.id)
    expect(ids.length).toBeGreaterThan(0)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^openrouter:[^/]+\/.+/)
  })

  it("uses enabled free-tier models for chat and title defaults", () => {
    const ids = NIRO_MODELS.map((model) => model.id)
    for (const id of [MODEL_DEFAULT, TITLE_MODEL]) {
      expect(ids).toContain(id)
      expect(FREE_MODELS_IDS).toContain(id)
    }
  })

  it.each([
    "openrouter:anthropic/claude-sonnet-5.6",
    "openrouter:anthropic/claude-opus-5.6",
    "openrouter:google/gemini-helium",
    "openrouter:openai/gpt-6.3-astra",
    "openrouter:openai/gpt-6.2-sol",
    "openrouter:openai/gpt-6.2-astra",
    "openrouter:minimax/minimax-m4",
    "openrouter:moonshotai/kimi-k3.2-flash",
    "openrouter:z-ai/glm-5.4",
    "openrouter:z-ai/glm-5.3-flash",
  ])("enables %s as a paid model", (id) => {
    expect(NIRO_MODELS.map((model) => model.id)).toContain(id)
    expect(FREE_MODELS_IDS).not.toContain(id)
  })

  it("derives free-tier access and recommendations from model policy", () => {
    expect(FREE_MODELS_IDS).toEqual(
      NIRO_MODELS.filter((model) => model.free).map((model) => model.id)
    )
    expect(DEFAULT_FAVORITE_MODELS).toEqual(
      NIRO_MODELS.filter((model) => model.recommended).map((model) => model.id)
    )
    expect(DEFAULT_FAVORITE_MODELS.length).toBeGreaterThan(0)
  })
})
