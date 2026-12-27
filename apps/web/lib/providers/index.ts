import {
  Claude,
  DeepSeek,
  Gemini,
  Grok,
  Minimax,
  Moonshot,
  OpenAI,
  Perplexity,
  ZAI,
} from "@lobehub/icons"
import type { ComponentType, SVGProps } from "react"

type Provider = {
  id: string
  name: string
  icon: ComponentType<SVGProps<SVGSVGElement>>
}

export const PROVIDERS: Provider[] = [
  { id: "openai", name: "OpenAI", icon: OpenAI },
  { id: "claude", name: "Claude", icon: Claude.Color },
  { id: "gemini", name: "Gemini", icon: Gemini.Color },
  { id: "deepseek", name: "DeepSeek", icon: DeepSeek.Color },
  { id: "xai", name: "xAI", icon: Grok },
  { id: "perplexity", name: "Perplexity", icon: Perplexity.Color },
  { id: "z-ai", name: "Z.ai", icon: ZAI },
  { id: "minimax", name: "MiniMax", icon: Minimax.Color },
  { id: "moonshot", name: "Moonshot", icon: Moonshot },
]
