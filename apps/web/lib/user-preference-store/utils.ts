import type { Tables, TablesInsert } from "@niro/shared/database.types"
import { z } from "zod"

export type LayoutType = "sidebar" | "fullscreen"

export type UserPreferences = {
  layout: LayoutType
  promptSuggestions: boolean
  showToolInvocations: boolean
  memoryEnabled: boolean
  hiddenModels: string[]
}

export const defaultPreferences: UserPreferences = {
  layout: "fullscreen",
  promptSuggestions: true,
  showToolInvocations: true,
  memoryEnabled: false,
  hiddenModels: [],
}

/** Accepts any object. Missing or unusable settings take their default. */
export const preferencesSchema: z.ZodType<UserPreferences> = z.object({
  layout: z.enum(["sidebar", "fullscreen"]).catch(defaultPreferences.layout),
  promptSuggestions: z.boolean().catch(defaultPreferences.promptSuggestions),
  showToolInvocations: z
    .boolean()
    .catch(defaultPreferences.showToolInvocations),
  memoryEnabled: z.boolean().catch(defaultPreferences.memoryEnabled),
  hiddenModels: z.array(z.string()).catch(defaultPreferences.hiddenModels),
})

export function convertFromApiFormat(
  row: Tables<"user_preferences">
): UserPreferences {
  return preferencesSchema.parse({
    layout: row.layout,
    promptSuggestions: row.prompt_suggestions,
    showToolInvocations: row.show_tool_invocations,
    memoryEnabled: row.memory_enabled,
    hiddenModels: row.hidden_models,
  })
}

/** Settings that weren't given stay undefined, which JSON leaves out. */
export function convertToApiFormat(
  preferences: Partial<UserPreferences>
): Omit<TablesInsert<"user_preferences">, "user_id"> {
  return {
    layout: preferences.layout,
    prompt_suggestions: preferences.promptSuggestions,
    show_tool_invocations: preferences.showToolInvocations,
    memory_enabled: preferences.memoryEnabled,
    hidden_models: preferences.hiddenModels,
  }
}
