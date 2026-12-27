import { CONNECTOR_TOOLKITS } from "@/lib/connectors/definitions"
import type { Features } from "@/lib/features"

export const allFeatures: Features = {
  hasWebSearch: true,
  hasImageGeneration: true,
  hasMemory: true,
  connectors: [...CONNECTOR_TOOLKITS],
}

export const noFeatures: Features = {
  hasWebSearch: false,
  hasImageGeneration: false,
  hasMemory: false,
  connectors: [],
}
