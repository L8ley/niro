type NiroModelPolicy = {
  id: string
  free?: boolean
  recommended?: boolean
}

export const NIRO_MODELS: NiroModelPolicy[] = [
  { id: "openrouter:openai/gpt-6-luna", free: true, recommended: true },
  { id: "openrouter:anthropic/claude-sonnet-5.6", recommended: true },
  { id: "openrouter:google/gemini-helium", recommended: true },
  { id: "openrouter:openai/gpt-6.3-astra" },
  { id: "openrouter:openai/gpt-6.2-sol" },
  { id: "openrouter:openai/gpt-6.2-astra" },
  { id: "openrouter:openai/gpt-6.1-sol" },
  { id: "openrouter:openai/gpt-6.1-terra" },
  { id: "openrouter:openai/gpt-6-astra" },
  { id: "openrouter:anthropic/claude-fable-5.2" },
  { id: "openrouter:anthropic/claude-opus-5.6" },
  { id: "openrouter:anthropic/claude-opus-5.5" },
  { id: "openrouter:anthropic/claude-sonnet-5.5" },
  { id: "openrouter:anthropic/claude-haiku-5.5", free: true },
  { id: "openrouter:google/gemini-4-carbon" },
  { id: "openrouter:google/gemini-4-hydrogen" },
  { id: "openrouter:deepseek/deepseek-v4.1-flash-1214", free: true },
  { id: "openrouter:deepseek/deepseek-v4.1-flash-1017", free: true },
  { id: "openrouter:deepseek/deepseek-v4-pro-0813" },
  { id: "openrouter:minimax/minimax-m4" },
  { id: "openrouter:minimax/minimax-m3.1-flash", free: true },
  { id: "openrouter:moonshotai/kimi-k3.2-flash" },
  { id: "openrouter:moonshotai/kimi-k3.1-pro" },
  { id: "openrouter:x-ai/grok-4.7" },
  { id: "openrouter:z-ai/glm-5.4" },
  { id: "openrouter:z-ai/glm-5.3" },
  { id: "openrouter:z-ai/glm-5.3-flash" },
  { id: "openrouter:perplexity/sonar", free: true },
  { id: "openrouter:perplexity/sonar-pro-search" },
]

export const MODEL_DEFAULT = "openrouter:openai/gpt-6-luna"
export const TITLE_MODEL = MODEL_DEFAULT
export const MODEL_CATALOG_REVALIDATE_SECONDS = 60 * 60

export const FREE_MODELS_IDS = NIRO_MODELS.filter((model) => model.free).map(
  (model) => model.id
)

export const DEFAULT_FAVORITE_MODELS = NIRO_MODELS.filter(
  (model) => model.recommended
).map((model) => model.id)
