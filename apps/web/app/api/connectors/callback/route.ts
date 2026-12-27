import { authenticateRequest } from "@/lib/auth/authenticate-request"
import { authErrorUrl } from "@/lib/auth/errors"
import { getConnectorConnections } from "@/lib/tools/connectors"
import { NextResponse } from "next/server"

export async function GET(req: Request): Promise<Response> {
  const { searchParams } = new URL(req.url)
  const accountId = searchParams.get("connected_account_id")
  const failed = authErrorUrl(req.url, "connection_failed")
  if (searchParams.get("status") !== "success" || !accountId) {
    return NextResponse.redirect(failed)
  }

  try {
    const { userId } = await authenticateRequest()
    if (!userId) {
      return NextResponse.redirect(authErrorUrl(req.url, "sign_in_required"))
    }

    const connections = await getConnectorConnections(userId)
    if (!connections.some(({ id }) => id === accountId)) {
      return NextResponse.redirect(failed)
    }

    return NextResponse.redirect(
      new URL("/?settings=connections&connection_success=true", req.url)
    )
  } catch (error) {
    console.error("Error in connector callback:", error)
    return NextResponse.redirect(failed)
  }
}
