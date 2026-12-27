import { authenticateRequest } from "@/lib/auth/authenticate-request"
import { CONNECTOR_TOOLKITS } from "@/lib/connectors/definitions"
import {
  authorizeConnector,
  getComposio,
  getConnectorConnections,
} from "@/lib/tools/connectors"
import { NextResponse } from "next/server"
import { z } from "zod"

const connectSchema = z.object({ toolkit: z.enum(CONNECTOR_TOOLKITS) })

// GET - List the user's connector connections
export async function GET() {
  const { userId } = await authenticateRequest()
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    return NextResponse.json({
      connections: await getConnectorConnections(userId),
    })
  } catch (error) {
    console.error("Error fetching connections:", error)
    return NextResponse.json(
      { error: "Failed to fetch connections" },
      { status: 500 }
    )
  }
}

// POST - Initiate a new connection (returns Composio OAuth redirect URL)
export async function POST(req: Request) {
  const { userId } = await authenticateRequest()
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const parsed = connectSchema.safeParse(
      await req.json().catch(() => undefined)
    )
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid or missing toolkit" },
        { status: 400 }
      )
    }

    const connectionRequest = await authorizeConnector(
      userId,
      parsed.data.toolkit,
      new URL("/api/connectors/callback", req.url).toString()
    )

    return NextResponse.json({ redirectUrl: connectionRequest.redirectUrl })
  } catch (error) {
    console.error("Error in POST /api/connectors:", error)
    return NextResponse.json(
      { error: "Failed to initiate connection" },
      { status: 500 }
    )
  }
}

// DELETE - Disconnect a connector
export async function DELETE(req: Request) {
  const { userId } = await authenticateRequest()
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const { searchParams } = new URL(req.url)
    const connectionId = searchParams.get("connectionId")

    if (!connectionId) {
      return NextResponse.json(
        { error: "Connection ID is required" },
        { status: 400 }
      )
    }

    const connection = (await getConnectorConnections(userId)).find(
      ({ id }) => id === connectionId
    )

    if (!connection) {
      return NextResponse.json(
        { error: "Connection not found" },
        { status: 404 }
      )
    }

    try {
      await getComposio().connectedAccounts.delete(connection.id)
    } catch (error) {
      console.error("Composio delete error:", error)
      return NextResponse.json(
        {
          error: `Failed to disconnect ${connection.toolkit}. Please try again.`,
        },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      message: `Successfully disconnected ${connection.toolkit}`,
    })
  } catch (error) {
    console.error("Error in DELETE /api/connectors:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
