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

const { DELETE, GET, POST } = await import("@/app/api/connectors/route")

const connection = {
  id: "account-gmail",
  toolkit: "gmail",
  status: "ACTIVE",
  createdAt: "2026-08-12T00:00:00.000Z",
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.authenticateRequest.mockResolvedValue({ userId: "user-1" })
  mocks.getConnectorConnections.mockResolvedValue([connection])
})

describe("/api/connectors", () => {
  it("lists Composio connections", async () => {
    const response = await GET()

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      connections: [connection],
    })
    expect(mocks.getConnectorConnections).toHaveBeenCalledWith("user-1")
  })

  it("starts authorization through a Composio session", async () => {
    mocks.authorizeConnector.mockResolvedValue({
      redirectUrl: "https://connect.composio.dev/link/test",
    })

    const response = await POST(
      new Request("http://localhost/api/connectors", {
        method: "POST",
        body: JSON.stringify({ toolkit: "gmail" }),
      })
    )

    expect(response.status).toBe(200)
    expect(mocks.authorizeConnector).toHaveBeenCalledWith(
      "user-1",
      "gmail",
      "http://localhost/api/connectors/callback"
    )
  })

  it.each([
    ["an unknown toolkit", JSON.stringify({ toolkit: "dropbox" })],
    ["a missing toolkit", "{}"],
    ["an unreadable body", "{"],
  ])("rejects %s without starting authorization", async (_name, body) => {
    const response = await POST(
      new Request("http://localhost/api/connectors", { method: "POST", body })
    )

    expect(response.status).toBe(400)
    expect(mocks.authorizeConnector).not.toHaveBeenCalled()
  })

  it("deletes only a connection owned by the Composio user", async () => {
    const response = await DELETE(
      new Request(
        "http://localhost/api/connectors?connectionId=account-gmail",
        { method: "DELETE" }
      )
    )

    expect(response.status).toBe(200)
    expect(mocks.deleteConnection).toHaveBeenCalledWith("account-gmail")
  })

  it("rejects a connection that is not owned by the Composio user", async () => {
    const response = await DELETE(
      new Request(
        "http://localhost/api/connectors?connectionId=account-other",
        { method: "DELETE" }
      )
    )

    expect(response.status).toBe(404)
    expect(mocks.deleteConnection).not.toHaveBeenCalled()
  })
})
