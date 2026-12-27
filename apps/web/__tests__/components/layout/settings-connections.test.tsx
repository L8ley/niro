import { allFeatures } from "@/__tests__/features"
import "@/__tests__/ui-sdk-setup"
import { Connectors } from "@/app/components/layout/settings/connections/connectors"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ user: { id: "test-user" }, features: allFeatures }),
}))

afterEach(() => vi.unstubAllGlobals())

const gmailConnection = {
  id: "account-gmail",
  toolkit: "gmail",
  status: "ACTIVE",
  createdAt: "2026-08-12T00:00:00.000Z",
}

function createQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } })
}

function renderConnections(client = createQueryClient()) {
  return render(
    <QueryClientProvider client={client}>
      <Connectors />
    </QueryClientProvider>
  )
}

it("shows the app cards while checking status and after a failed first load", async () => {
  const firstLoad = Promise.withResolvers<Response>()
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockReturnValueOnce(firstLoad.promise)
      .mockResolvedValueOnce(Response.json({ connections: [gmailConnection] }))
  )
  renderConnections()

  for (const name of [
    "Gmail",
    "Google Calendar",
    "Google Drive",
    "Notion",
    "Slack",
  ]) {
    expect(screen.getByRole("heading", { name })).toBeTruthy()
  }
  expect(screen.getByRole("status").textContent).toMatch(/checking/i)
  expect(screen.queryByRole("button", { name: /^Connect / })).toBeNull()

  firstLoad.resolve(Response.json({ connections: null }))
  expect(await screen.findByRole("alert")).toBeTruthy()
  expect(screen.getByRole("heading", { name: "Gmail" })).toBeTruthy()
  expect(screen.queryByRole("button", { name: /^Connect / })).toBeNull()

  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  expect(
    await screen.findByRole("button", { name: "Disconnect Gmail" })
  ).toBeTruthy()
})

it("keeps the last known connections visible during a refresh and after it fails", async () => {
  const refresh = Promise.withResolvers<Response>()
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ connections: [gmailConnection] }))
      .mockReturnValueOnce(refresh.promise)
  )
  const client = createQueryClient()
  const view = renderConnections(client)
  await screen.findByRole("button", { name: "Disconnect Gmail" })
  view.unmount()

  renderConnections(client)
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  expect(screen.getByRole("button", { name: "Disconnect Gmail" })).toBeTruthy()

  refresh.resolve(new Response(null, { status: 503 }))
  expect((await screen.findByRole("alert")).textContent).toMatch(/refresh/i)
  expect(screen.getByRole("button", { name: "Disconnect Gmail" })).toBeTruthy()
})

it("updates a disconnected card while older and newer reads are still pending", async () => {
  const earlierRefresh = Promise.withResolvers<Response>()
  const latestRefresh = Promise.withResolvers<Response>()
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ connections: [gmailConnection] }))
      .mockReturnValueOnce(earlierRefresh.promise)
      .mockResolvedValueOnce(Response.json({ success: true }))
      .mockReturnValueOnce(latestRefresh.promise)
  )
  const client = createQueryClient()
  const view = renderConnections(client)
  await screen.findByRole("button", { name: "Disconnect Gmail" })
  view.unmount()

  renderConnections(client)
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  fireEvent.click(screen.getByRole("button", { name: "Disconnect Gmail" }))
  await waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(
      "/api/connectors?connectionId=account-gmail",
      { method: "DELETE" }
    )
  )
  expect(
    await screen.findByRole("button", { name: "Connect Gmail" })
  ).toBeTruthy()
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(4))
  await act(async () => {
    earlierRefresh.resolve(Response.json({ connections: [gmailConnection] }))
  })
  expect(screen.getByRole("button", { name: "Connect Gmail" })).toBeTruthy()
  await act(async () => {
    latestRefresh.resolve(Response.json({ connections: [] }))
  })
})
