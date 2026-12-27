import {
  convertFromApiFormat,
  convertToApiFormat,
  defaultPreferences,
} from "@/lib/user-preference-store/utils"
import { describe, expect, it } from "vitest"

const baseApiData = {
  id: "123",
  user_id: "user-1",
  created_at: "2024-01-01",
  updated_at: "2024-01-01",
}

describe("convertFromApiFormat", () => {
  it("converts snake_case API format to camelCase", () => {
    const result = convertFromApiFormat({
      ...baseApiData,
      layout: "sidebar",
      prompt_suggestions: false,
      show_tool_invocations: false,
      show_conversation_previews: false,
      memory_enabled: false,
      hidden_models: ["model-1", "model-2"],
    })

    expect(result).toEqual({
      layout: "sidebar",
      promptSuggestions: false,
      showToolInvocations: false,
      memoryEnabled: false,
      hiddenModels: ["model-1", "model-2"],
    })
  })

  it("applies default values for null fields", () => {
    const result = convertFromApiFormat({
      ...baseApiData,
      layout: null,
      prompt_suggestions: null,
      show_tool_invocations: null,
      show_conversation_previews: null,
      memory_enabled: null,
      hidden_models: null,
    })

    expect(result).toEqual(defaultPreferences)
  })

  it("preserves false boolean values", () => {
    const result = convertFromApiFormat({
      ...baseApiData,
      layout: "fullscreen",
      prompt_suggestions: false,
      show_tool_invocations: false,
      show_conversation_previews: false,
      memory_enabled: false,
      hidden_models: [],
    })

    expect(result.promptSuggestions).toBe(false)
    expect(result.showToolInvocations).toBe(false)
  })
})

describe("convertToApiFormat", () => {
  it("converts camelCase to snake_case API format", () => {
    const result = convertToApiFormat({
      layout: "sidebar",
      promptSuggestions: false,
      showToolInvocations: false,
      memoryEnabled: true,
      hiddenModels: ["model-1"],
    })

    expect(result).toEqual({
      layout: "sidebar",
      prompt_suggestions: false,
      show_tool_invocations: false,
      memory_enabled: true,
      hidden_models: ["model-1"],
    })
  })

  it("only includes defined fields", () => {
    expect(convertToApiFormat({ layout: "fullscreen" })).toEqual({
      layout: "fullscreen",
    })
    expect(convertToApiFormat({})).toEqual({})
  })
})

describe("defaultPreferences", () => {
  it("has expected default values", () => {
    expect(defaultPreferences).toEqual({
      layout: "fullscreen",
      promptSuggestions: true,
      showToolInvocations: true,
      memoryEnabled: false,
      hiddenModels: [],
    })
  })
})
