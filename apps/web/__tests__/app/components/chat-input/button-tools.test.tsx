import { allFeatures, noFeatures } from "@/__tests__/features"
import "@/__tests__/ui-sdk-setup"
import { ButtonTools } from "@/app/components/chat-input/button-tools"
import { getDisabledConnectors } from "@/lib/connectors/client"
import { getImageGenEnabled } from "@/lib/tools/image-generation-client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { JSDOM } from "jsdom"
import { useState } from "react"
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ user: { id: "test-user" }, features: app.features }),
}))

const app = { features: allFeatures }

const agent = createAgent()
const storageWindow = new JSDOM("", { url: "http://localhost" }).window
const gmailConnection = {
  id: "account-gmail",
  toolkit: "gmail",
  status: "ACTIVE",
  createdAt: "2026-08-12T00:00:00.000Z",
}

beforeEach(() => {
  vi.stubGlobal("localStorage", storageWindow.localStorage)
  localStorage.clear()
  app.features = allFeatures
})
afterEach(() => vi.unstubAllGlobals())
afterAll(() => storageWindow.close())

function renderTools(isAuthenticated = true) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  function ComposerTools() {
    const [enableSearch, setEnableSearch] = useState(true)
    return (
      <ButtonTools
        enableSearch={enableSearch}
        setEnableSearch={setEnableSearch}
        isAuthenticated={isAuthenticated}
      />
    )
  }

  render(
    <QueryClientProvider client={queryClient}>
      <ComposerTools />
    </QueryClientProvider>
  )
}

function renderToolsTrigger(isAuthenticated?: boolean) {
  renderTools(isAuthenticated)
  return screen.getByRole("button", { name: "Tools" })
}

it("keeps tools available while checking connections and offers a retry after failure", async () => {
  const firstLoad = Promise.withResolvers<Response>()
  const fetchConnections = vi
    .fn()
    .mockReturnValueOnce(firstLoad.promise)
    .mockResolvedValueOnce(Response.json({ connections: [gmailConnection] }))
  vi.stubGlobal("fetch", fetchConnections)

  const trigger = renderToolsTrigger()
  expect(fetchConnections).not.toHaveBeenCalled()
  fireEvent.click(trigger)

  expect((await screen.findByRole("status")).textContent).toMatch(/checking/i)
  expect(fetchConnections).toHaveBeenCalledOnce()
  expect(screen.getByRole("switch", { name: "Web search" })).toBeTruthy()
  expect(screen.getByText("Gmail")).toBeTruthy()
  expect(screen.queryByRole("button", { name: /^Connect / })).toBeNull()

  firstLoad.resolve(new Response(null, { status: 503 }))
  expect((await screen.findByRole("alert")).textContent).toMatch(
    /couldn't load/i
  )
  expect(screen.queryByRole("button", { name: /^Connect / })).toBeNull()

  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  expect(await screen.findByRole("switch", { name: "Gmail" })).toBeTruthy()
  expect(screen.getByRole("button", { name: "Connect Slack" })).toBeTruthy()
  expect(
    screen
      .getByRole("link", { name: "Manage connections" })
      .getAttribute("href")
  ).toBe("?settings=connections")

  fireEvent.keyDown(screen.getByRole("switch", { name: "Gmail" }), {
    key: "Escape",
  })
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  expect(document.activeElement).toBe(trigger)
  expect(screen.queryByText("Gmail enabled")).toBeNull()
})

it("exposes named switches and applies chat and stored preferences through them", async () => {
  const connections = [
    gmailConnection,
    { ...gmailConnection, id: "account-slack", toolkit: "slack" },
  ]
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ connections }))
  )
  renderTools()
  const popover = agent
    .snapshot()
    .find((entry) => entry.component === "popover" && entry.label === "Tools")
  if (!popover)
    throw new Error("Tools popover is missing from the agent snapshot")

  const opened = await agent.act({
    steps: [{ ref: popover.ref, action: "setOpen", args: [true] }],
  })
  expect(opened.ok, opened.error?.message).toBe(true)
  expect(screen.getByRole("dialog", { name: "Tools" })).toBeTruthy()
  await screen.findByRole("switch", { name: "Gmail", checked: true })
  expect(
    screen.getByRole("switch", { name: "Slack", checked: true })
  ).toBeTruthy()
  expect(screen.queryByText("2 connections enabled")).toBeNull()

  const toolNames = ["Web search", "Image generation", "Gmail"]
  const labels = agent
    .snapshot()
    .filter((entry) => !entry.offPage)
    .map((entry) => entry.label)
  expect(labels).toEqual(expect.arrayContaining(toolNames))

  const result = await agent.act({
    steps: toolNames.map((ref) => ({
      ref,
      action: "setChecked",
      args: [false],
    })),
  })
  expect(result.ok, result.error?.message).toBe(true)
  for (const name of toolNames) {
    expect(screen.getByRole("switch", { name, checked: false })).toBeTruthy()
  }
  expect(getImageGenEnabled()).toBe(false)
  expect(getDisabledConnectors()).toEqual(["gmail"])
  expect(
    screen.getByRole("switch", { name: "Slack", checked: true })
  ).toBeTruthy()
  expect(screen.queryByText("Slack enabled")).toBeNull()
})

it("prompts guests to sign in without fetching connections", async () => {
  const fetchConnections = vi.fn()
  vi.stubGlobal("fetch", fetchConnections)

  const trigger = renderToolsTrigger(false)
  expect(trigger.getAttribute("aria-description")).toBeNull()
  fireEvent.click(trigger)

  expect(
    await screen.findByRole("button", { name: /Continue with Google/ })
  ).toBeTruthy()
  expect(screen.queryByRole("switch")).toBeNull()
  expect(fetchConnections).not.toHaveBeenCalled()
})

it("reports web search on the closed Tools button only when available", async () => {
  app.features = { ...noFeatures, hasWebSearch: true }
  const trigger = renderToolsTrigger()
  expect(trigger.getAttribute("aria-description")).toBe("Web search on")

  fireEvent.click(trigger)
  fireEvent.click(await screen.findByRole("switch", { name: "Web search" }))
  fireEvent.click(screen.getByRole("button", { name: "Close" }))
  expect(trigger.getAttribute("aria-description")).toBe("Web search off")
})

it("offers only the tools this server has keys for", async () => {
  app.features = { ...noFeatures, hasImageGeneration: true }
  const fetchConnections = vi.fn()
  vi.stubGlobal("fetch", fetchConnections)

  const trigger = renderToolsTrigger()
  expect(trigger.getAttribute("aria-description")).toBeNull()
  fireEvent.click(trigger)

  expect(
    await screen.findByRole("switch", { name: "Image generation" })
  ).toBeTruthy()
  expect(screen.queryByRole("switch", { name: "Web search" })).toBeNull()
  expect(screen.queryByText("Connections")).toBeNull()
  expect(fetchConnections).not.toHaveBeenCalled()
})

it("lists only the connectors this server has set up", async () => {
  app.features = { ...noFeatures, connectors: ["notion"] }
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ connections: [] }))
  )

  fireEvent.click(renderToolsTrigger())

  expect(
    await screen.findByRole("button", { name: "Connect Notion" })
  ).toBeTruthy()
  expect(screen.queryByText("Gmail")).toBeNull()
  expect(screen.queryByRole("switch")).toBeNull()
})

it.each([true, false])(
  "hides the menu when there is nothing in it, signed in=%s",
  (isAuthenticated) => {
    app.features = noFeatures
    renderTools(isAuthenticated)

    expect(screen.queryByRole("button")).toBeNull()
  }
)
