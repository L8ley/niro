import { allFeatures, noFeatures } from "@/__tests__/features"
import "@/__tests__/ui-sdk-setup"
import { UsageSection } from "@/app/components/layout/settings/usage/usage-section"
import { DAILY_LIMIT_PRO_MODELS } from "@/lib/config"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

const account = vi.hoisted(() => ({ id: "free-user", premium: false }))
vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ user: account, features: app.features }),
}))

const app = { features: allFeatures }

const keyStatus = vi.hoisted(() => ({ openrouter: false }))
vi.mock("@/lib/model-store/provider", () => ({
  useModelCatalog: () => ({ userKeyStatus: keyStatus }),
}))

const usage = {
  dailyCount: 7,
  dailyProCount: 0,
  dailyImageCount: 1,
  dailyFileUploadCount: 2,
  dailyLimit: 50,
  imageLimit: 5,
  fileUploadLimit: 5,
  dailyVoiceCount: 3,
  voiceLimit: 25,
  resetAt: "2026-11-18T00:00:00.000Z",
}

function usagePanel(client: QueryClient) {
  return (
    <QueryClientProvider client={client}>
      <UsageSection />
    </QueryClientProvider>
  )
}

afterEach(() => {
  keyStatus.openrouter = false
  account.id = "free-user"
  account.premium = false
  app.features = allFeatures
  vi.unstubAllGlobals()
})

it("shows daily usage for the current account and plan", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json(usage))
      .mockResolvedValueOnce(Response.json({ ...usage, dailyCount: 4 }))
      .mockResolvedValueOnce(
        Response.json({
          ...usage,
          dailyCount: 11,
          dailyProCount: 2,
          fileUploadLimit: 50,
        })
      )
  )
  const client = new QueryClient()
  const view = render(usagePanel(client))
  expect(screen.getByRole("status").textContent).toMatch(/loading/i)
  expect(
    await screen.findByRole("meter", {
      name: "Free-model messages",
      value: { now: 7, max: 50 },
    })
  ).toBeTruthy()
  expect(
    screen.getByRole("meter", {
      name: "Image generations",
      value: { now: 1, max: 5 },
    })
  ).toBeTruthy()
  expect(
    screen.getByRole("meter", {
      name: "File uploads",
      value: { now: 2, max: 5 },
    })
  ).toBeTruthy()
  expect(
    screen.getByRole("meter", {
      name: "Voice recordings",
      value: { now: 3, max: 25 },
    })
  ).toBeTruthy()
  expect(
    screen.queryByRole("meter", { name: "Premium-model messages" })
  ).toBeNull()

  account.id = "second-user"
  view.rerender(usagePanel(client))
  expect(
    screen.queryByRole("meter", { name: "Free-model messages" })
  ).toBeNull()
  expect(
    await screen.findByRole("meter", {
      name: "Free-model messages",
      value: { now: 4 },
    })
  ).toBeTruthy()

  account.premium = true
  view.rerender(usagePanel(client))
  expect(
    await screen.findByRole("meter", {
      name: "Free-model messages",
      value: { now: 11, max: 50 },
    })
  ).toBeTruthy()
  expect(
    screen.getByRole("meter", {
      name: "Premium-model messages",
      value: { now: 2, max: DAILY_LIMIT_PRO_MODELS },
    })
  ).toBeTruthy()
  expect(
    screen.getByRole("meter", {
      name: "File uploads",
      value: { now: 2, max: 50 },
    })
  ).toBeTruthy()
})

it("leaves out limits for features this server has turned off", async () => {
  app.features = noFeatures
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(usage)))
  render(usagePanel(new QueryClient()))

  expect(
    await screen.findByRole("meter", { name: "File uploads" })
  ).toBeTruthy()
  expect(screen.queryByRole("meter", { name: "Image generations" })).toBeNull()
})

it.each([
  { hasKey: true, dailyProCount: 0 },
  { hasKey: false, dailyProCount: 3 },
])(
  "shows free-plan pro usage with key=$hasKey and count=$dailyProCount",
  async ({ hasKey, dailyProCount }) => {
    keyStatus.openrouter = hasKey
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          ...usage,
          dailyProCount,
        })
      )
    )
    render(usagePanel(new QueryClient()))
    expect(
      await screen.findByRole("meter", {
        name: "Premium-model messages",
        value: { now: dailyProCount, max: DAILY_LIMIT_PRO_MODELS },
      })
    ).toBeTruthy()
    expect(screen.queryByText(/OpenRouter key still count/)).toEqual(
      hasKey ? expect.any(HTMLElement) : null
    )
  }
)

it.each([
  ["unavailable", () => new Response(null, { status: 503 })],
  ["malformed", () => Response.json({ ...usage, dailyCount: -1 })],
] as const)("lets the user retry %s daily usage", async (_reason, response) => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(response())
      .mockResolvedValueOnce(Response.json(usage))
  )
  render(
    usagePanel(
      new QueryClient({ defaultOptions: { queries: { retry: false } } })
    )
  )
  expect(await screen.findByRole("alert")).toBeTruthy()
  expect(screen.queryByRole("meter")).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  expect(
    await screen.findByRole("meter", {
      name: "Free-model messages",
      value: { now: 7 },
    })
  ).toBeTruthy()
  expect(screen.queryByRole("alert")).toBeNull()
})
