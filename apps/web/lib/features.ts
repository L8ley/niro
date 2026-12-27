import {
  CONNECTOR_TOOLKITS,
  type ConnectorToolkit,
} from "@/lib/connectors/definitions"

export type Features = {
  hasWebSearch: boolean
  hasImageGeneration: boolean
  hasMemory: boolean
  connectors: ConnectorToolkit[]
}

export function getAuthConfigId(toolkit: ConnectorToolkit): string | undefined {
  return process.env[`COMPOSIO_AUTH_CONFIG_${toolkit.toUpperCase()}`]
}

// Reads server environment variables. Client components get this from useUser().
export function getFeatures(): Features {
  return {
    hasWebSearch: Boolean(process.env.EXA_API_KEY),
    hasImageGeneration: Boolean(process.env.OPENAI_API_KEY),
    hasMemory: Boolean(process.env.MEM0_API_KEY),
    connectors: process.env.COMPOSIO_API_KEY
      ? CONNECTOR_TOOLKITS.filter(getAuthConfigId)
      : [],
  }
}
