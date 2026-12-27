import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

const connectionsResponseSchema = z.object({
  connections: z.array(
    z.object({
      id: z.string(),
      toolkit: z.string(),
      status: z.literal("ACTIVE"),
      createdAt: z.string(),
    })
  ),
})

export function connectionsQueryOptions(userId: string | undefined) {
  return queryOptions({
    queryKey: ["connector-connections", userId],
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/connectors", { signal })
      if (!response.ok) throw new Error("Failed to fetch connections")
      return connectionsResponseSchema.parse(await response.json()).connections
    },
  })
}

export async function initiateConnection(toolkit: string): Promise<string> {
  const response = await fetch("/api/connectors", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ toolkit }),
  })
  if (!response.ok) throw new Error("Failed to initiate connection")
  const data = await response.json()
  if (!data.redirectUrl) throw new Error("No redirect URL received")
  return data.redirectUrl
}

// Connected toolkits are on by default; only opt-outs are stored.
const DISABLED_CONNECTORS_KEY = "disabled-connectors"

export function getDisabledConnectors(): string[] {
  try {
    return JSON.parse(localStorage.getItem(DISABLED_CONNECTORS_KEY) || "[]")
  } catch {
    return []
  }
}

export function setDisabledConnectors(toolkits: string[]): void {
  localStorage.setItem(DISABLED_CONNECTORS_KEY, JSON.stringify(toolkits))
}
