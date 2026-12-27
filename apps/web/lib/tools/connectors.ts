import "server-only"
import {
  CONNECTOR_TOOLKITS,
  CONNECTORS,
  type ConnectorToolkit,
} from "@/lib/connectors/definitions"
import { getAuthConfigId } from "@/lib/features"
import { Composio, type ToolRouterCreateSessionConfig } from "@composio/core"
import { VercelProvider } from "@composio/vercel"
import type { ToolSet } from "ai"

// Composio connector tools (live per-user tool calls)
// Docs: https://docs.composio.dev

function isConnectorToolkit(value: string): value is ConnectorToolkit {
  return (CONNECTOR_TOOLKITS as readonly string[]).includes(value)
}

function requireAuthConfigId(toolkit: ConnectorToolkit): string {
  const id = getAuthConfigId(toolkit)
  if (!id) {
    throw new Error(
      `Missing COMPOSIO_AUTH_CONFIG_${toolkit.toUpperCase()}. Create an auth config for ${toolkit} in the Composio dashboard and add its id to your environment.`
    )
  }
  return id
}

let client: Composio<VercelProvider> | null = null

export function getComposio(): Composio<VercelProvider> {
  const apiKey = process.env.COMPOSIO_API_KEY
  if (!apiKey) {
    throw new Error(
      "Missing COMPOSIO_API_KEY. Add COMPOSIO_API_KEY to your environment to enable connectors."
    )
  }
  client ??= new Composio({ apiKey, provider: new VercelProvider() })
  return client
}

type ConnectorConnection = {
  id: string
  toolkit: ConnectorToolkit
  status: "ACTIVE"
  createdAt: string
}

export async function getConnectorConnections(
  userId: string
): Promise<ConnectorConnection[]> {
  const { items } = await getComposio().connectedAccounts.list({
    userIds: [userId],
    toolkitSlugs: [...CONNECTOR_TOOLKITS],
    statuses: ["ACTIVE"],
    limit: 100,
    orderBy: "created_at",
  })

  return items.flatMap((account) =>
    isConnectorToolkit(account.toolkit.slug)
      ? [
          {
            id: account.id,
            toolkit: account.toolkit.slug,
            status: "ACTIVE" as const,
            createdAt: account.createdAt,
          },
        ]
      : []
  )
}

function getSessionConfig(toolkits: ConnectorToolkit[], preload = false) {
  return {
    toolkits,
    tags: ["readOnlyHint"],
    authConfigs: Object.fromEntries(
      toolkits.map((toolkit) => [toolkit, requireAuthConfigId(toolkit)])
    ),
    // Let Composio select the user's most recently connected active account.
    connectedAccounts: {},
    manageConnections: false,
    sandbox: { enable: false },
    ...(preload
      ? {
          preload: {
            tools: toolkits.flatMap(
              (toolkit) => CONNECTORS[toolkit].preloadedTools
            ),
          },
        }
      : {}),
  } satisfies ToolRouterCreateSessionConfig
}

export async function authorizeConnector(
  userId: string,
  toolkit: ConnectorToolkit,
  callbackUrl: string
) {
  const session = await getComposio().sessions.create(
    userId,
    getSessionConfig([toolkit])
  )
  return session.authorize(toolkit, { callbackUrl })
}

export async function getConnectorTools(
  userId: string,
  toolkits: string[],
  existingSessionId?: string | null
): Promise<{ tools: ToolSet; sessionId: string | null }> {
  const enabledToolkits = [...new Set(toolkits.filter(isConnectorToolkit))]

  if (enabledToolkits.length === 0) {
    return { tools: {}, sessionId: existingSessionId ?? null }
  }

  try {
    const sessionConfig = getSessionConfig(enabledToolkits, true)

    const composio = getComposio()
    let session

    if (existingSessionId) {
      try {
        session = await composio.sessions.use(existingSessionId)
        await session.update(sessionConfig)
      } catch (error) {
        console.warn(
          "Failed to reuse Composio session; creating a new one:",
          error
        )
      }
    }

    session ??= await composio.sessions.create(userId, sessionConfig)

    return {
      tools: await session.tools(),
      sessionId: session.sessionId,
    }
  } catch (error) {
    // A connector outage shouldn't take down the whole chat request
    console.error("Failed to fetch connector tools:", error)
    return { tools: {}, sessionId: existingSessionId ?? null }
  }
}
