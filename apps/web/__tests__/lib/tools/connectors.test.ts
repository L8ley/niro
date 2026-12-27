import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => {
  const tools = { composioSearch: {} }
  const session = {
    authorize: vi.fn(),
    sessionId: "session-new",
    tools: vi.fn(async () => tools),
    update: vi.fn(async () => undefined),
  }

  return {
    create: vi.fn(async () => session),
    list: vi.fn(async () => ({
      items: [
        {
          id: "account-gmail",
          toolkit: { slug: "gmail" },
          status: "ACTIVE",
          createdAt: "2026-08-12T00:00:00.000Z",
        },
      ],
    })),
    session,
    tools,
    use: vi.fn(async () => session),
  }
})

vi.mock("server-only", () => ({}))
vi.mock("@composio/core", () => ({
  Composio: vi.fn(function Composio() {
    return {
      connectedAccounts: { list: mocks.list },
      sessions: { create: mocks.create, use: mocks.use },
    }
  }),
}))
vi.mock("@composio/vercel", () => ({
  VercelProvider: vi.fn(function VercelProvider() {}),
}))

const { authorizeConnector, getConnectorConnections, getConnectorTools } =
  await import("@/lib/tools/connectors")

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("COMPOSIO_API_KEY", "test-key")
  vi.stubEnv("COMPOSIO_AUTH_CONFIG_GMAIL", "auth-gmail")
})

describe("getConnectorTools", () => {
  it("authorizes through a restricted Composio session", async () => {
    mocks.session.authorize.mockResolvedValue({
      redirectUrl: "https://connect",
    })

    await authorizeConnector(
      "user-1",
      "gmail",
      "http://localhost/api/connectors/callback"
    )

    expect(mocks.create).toHaveBeenCalledWith("user-1", {
      toolkits: ["gmail"],
      tags: ["readOnlyHint"],
      authConfigs: { gmail: "auth-gmail" },
      connectedAccounts: {},
      manageConnections: false,
      sandbox: { enable: false },
    })
    expect(mocks.session.authorize).toHaveBeenCalledWith("gmail", {
      callbackUrl: "http://localhost/api/connectors/callback",
    })
  })

  it("creates a restricted session for a new chat", async () => {
    const result = await getConnectorTools("user-1", ["gmail"])

    expect(mocks.create).toHaveBeenCalledWith("user-1", {
      toolkits: ["gmail"],
      tags: ["readOnlyHint"],
      authConfigs: { gmail: "auth-gmail" },
      connectedAccounts: {},
      manageConnections: false,
      sandbox: { enable: false },
      preload: {
        tools: ["GMAIL_FETCH_EMAILS", "GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID"],
      },
    })
    expect(result).toEqual({ tools: mocks.tools, sessionId: "session-new" })
  })

  it("reuses and updates an existing chat session", async () => {
    await getConnectorTools("user-1", ["gmail"], "session-existing")

    expect(mocks.use).toHaveBeenCalledWith("session-existing")
    expect(mocks.session.update).toHaveBeenCalledWith({
      toolkits: ["gmail"],
      tags: ["readOnlyHint"],
      authConfigs: { gmail: "auth-gmail" },
      connectedAccounts: {},
      manageConnections: false,
      sandbox: { enable: false },
      preload: {
        tools: ["GMAIL_FETCH_EMAILS", "GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID"],
      },
    })
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it("reads active connection status from Composio", async () => {
    await expect(getConnectorConnections("user-1")).resolves.toEqual([
      {
        id: "account-gmail",
        toolkit: "gmail",
        status: "ACTIVE",
        createdAt: "2026-08-12T00:00:00.000Z",
      },
    ])
    expect(mocks.list).toHaveBeenCalledWith({
      userIds: ["user-1"],
      toolkitSlugs: [
        "gmail",
        "googlecalendar",
        "googledrive",
        "notion",
        "slack",
      ],
      statuses: ["ACTIVE"],
      limit: 100,
      orderBy: "created_at",
    })
  })
})
