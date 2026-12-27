import { GET as callback } from "@/app/api/connectors/callback/route"
import { DELETE, GET, POST } from "@/app/api/connectors/route"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  authenticateRequest: vi.fn(),
  authorizeConnector: vi.fn(),
  deleteConnection: vi.fn(),
  getConnectorConnections: vi.fn(),
}))

vi.mock("@/lib/auth/authenticate-request", () => ({
  authenticateRequest: mocks.authenticateRequest,
}))
vi.mock("@/lib/tools/connectors", () => ({
  authorizeConnector: mocks.authorizeConnector,
  getConnectorConnections: mocks.getConnectorConnections,
  getComposio: () => ({
    connectedAccounts: { delete: mocks.deleteConnection },
  }),
}))

const url = "http://localhost/api/connectors"
const requests = {
  list: () => GET(),
  connect: () =>
    POST(
      new Request(url, {
        method: "POST",
        body: JSON.stringify({ toolkit: "gmail" }),
      })
    ),
  disconnect: (query = "?connectionId=account-gmail") =>
    DELETE(new Request(url + query, { method: "DELETE" })),
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, "error").mockImplementation(() => {})
  mocks.authenticateRequest.mockResolvedValue({ userId: "user-1" })
  mocks.getConnectorConnections.mockResolvedValue([
    { id: "account-gmail", toolkit: "gmail", status: "ACTIVE", createdAt: "" },
  ])
})

it.each(["list", "connect", "disconnect"] as const)(
  "requires sign-in to %s",
  async (action) => {
    mocks.authenticateRequest.mockResolvedValue({ userId: null })

    const response = await requests[action]()

    expect(response.status).toBe(401)
    expect(mocks.getConnectorConnections).not.toHaveBeenCalled()
    expect(mocks.authorizeConnector).not.toHaveBeenCalled()
  }
)

it("asks which connection to disconnect", async () => {
  expect((await requests.disconnect("")).status).toBe(400)
  expect(mocks.deleteConnection).not.toHaveBeenCalled()
})

it.each([
  ["list", mocks.getConnectorConnections],
  ["connect", mocks.authorizeConnector],
  ["disconnect", mocks.getConnectorConnections],
  ["disconnect", mocks.deleteConnection],
] as const)(
  "hides Composio's error when it can't %s",
  async (action, composioCall) => {
    composioCall.mockRejectedValue(new Error("ck_secret rejected"))

    const response = await requests[action]()
    const body = await response.json()

    expect(response.status).toBe(500)
    expect(body.error).toEqual(expect.any(String))
    expect(JSON.stringify(body)).not.toContain("ck_secret")
  }
)

describe("connector callback", () => {
  async function destination(query: string) {
    const response = await callback(new Request(url + "/callback?" + query))
    expect(response.status).toBe(307)
    return new URL(response.headers.get("location") ?? "")
  }

  const success = "status=success&connected_account_id=account-gmail"

  it("opens settings for a verified connection", async () => {
    const target = await destination(success)
    expect(target.searchParams.get("settings")).toBe("connections")
    expect(target.searchParams.get("connection_success")).toBe("true")
  })

  it("checks the signed-in user's active connections", async () => {
    mocks.getConnectorConnections.mockImplementation(async (userId: string) =>
      userId === "user-2" ? [{ id: "account-gmail" }] : []
    )
    const target = await destination(success)
    expect(target.pathname).toBe("/auth/error")
    expect(target.searchParams.get("code")).toBe("connection_failed")
  })

  it("requires sign-in", async () => {
    mocks.authenticateRequest.mockResolvedValue({ userId: null })
    expect((await destination(success)).searchParams.get("code")).toBe(
      "sign_in_required"
    )
  })

  it("reports a connection failure if verification fails", async () => {
    mocks.getConnectorConnections.mockRejectedValue(
      new Error("Private details")
    )
    const target = await destination(success)
    expect(target.search).toBe("?code=connection_failed")
  })

  it.each(["status=error", "status=success"])(
    "rejects an incomplete callback with %s",
    async (query) => {
      expect((await destination(query)).searchParams.get("code")).toBe(
        "connection_failed"
      )
    }
  )
})
