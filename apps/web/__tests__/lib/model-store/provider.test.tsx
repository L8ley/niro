import { ModelProvider, useModelCatalog } from "@/lib/model-store/provider"
import { NIRO_MODELS } from "@niro/shared/models/config"
import type { ModelConfig } from "@niro/shared/models/types"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import type { PropsWithChildren } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  user: { premium: false, favorite_models: [] as string[] },
  refreshUser: vi.fn(),
}))

vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ user: mocks.user, refreshUser: mocks.refreshUser }),
}))

const freePolicy = NIRO_MODELS.find((policy) => policy.free)
const paidPolicy = NIRO_MODELS.find((policy) => !policy.free)
if (!freePolicy || !paidPolicy)
  throw new Error("Provider tests require free and paid model policies")

const freeModelId = freePolicy.id
const paidModelId = paidPolicy.id
const queryClients: QueryClient[] = []
const fetchMock = vi.fn<typeof fetch>()

function createModel(id: string): ModelConfig {
  return {
    id,
    name: `Initial ${id}`,
    provider: "OpenRouter",
    providerId: "openrouter",
    baseProviderId: "openai",
    inputCost: 0,
    outputCost: 0,
  }
}

const initialModels = [createModel(freeModelId), createModel(paidModelId)]

function renderModelProvider(
  cachedModels: ModelConfig[] | null = initialModels
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  if (cachedModels) queryClient.setQueryData(["models"], cachedModels)
  queryClients.push(queryClient)
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={queryClient}>
        <ModelProvider>{children}</ModelProvider>
      </QueryClientProvider>
    )
  }
  return renderHook(() => useModelCatalog(), { wrapper: Wrapper })
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.user = { premium: false, favorite_models: [] }
  fetchMock.mockImplementation(async (input) => {
    if (input === "/api/user-key-status")
      return Response.json({ openrouter: false })
    throw new Error(`Unexpected request: ${String(input)}`)
  })
  vi.stubGlobal("fetch", fetchMock)
})

afterEach(() => {
  cleanup()
  for (const queryClient of queryClients.splice(0)) queryClient.clear()
  vi.unstubAllGlobals()
})

describe("model provider", () => {
  it("uses cached metadata and keeps free-tier access separate from provider prices", async () => {
    const { result } = renderModelProvider()

    await waitFor(() =>
      expect(result.current.userKeyStatus.openrouter).toBe(false)
    )

    expect(result.current.models).toEqual([
      { ...initialModels[0], accessible: true },
      { ...initialModels[1], accessible: false },
    ])
    expect(result.current.catalogStatus).toBe("ready")
  })

  it("grants premium users access to enabled paid models", async () => {
    mocks.user.premium = true
    const { result } = renderModelProvider()

    await waitFor(() =>
      expect(result.current.models.every((model) => model.accessible)).toBe(
        true
      )
    )
  })

  it("grants BYOK users access after checking their saved key", async () => {
    fetchMock.mockResolvedValue(Response.json({ openrouter: true }))
    const { result } = renderModelProvider()

    await waitFor(() =>
      expect(result.current.userKeyStatus.openrouter).toBe(true)
    )

    expect(result.current.models.every((model) => model.accessible)).toBe(true)
  })

  it("keeps the last key status when checking it again fails", async () => {
    let keyStatus = Response.json({ openrouter: true })
    fetchMock.mockImplementation(async (input) => {
      if (input === "/api/user-key-status") return keyStatus
      return Response.json({ error: "Unavailable" }, { status: 503 })
    })
    const { result } = renderModelProvider()
    await waitFor(() =>
      expect(result.current.userKeyStatus.openrouter).toBe(true)
    )

    keyStatus = Response.json({ error: "Unavailable" }, { status: 500 })
    await act(async () => {
      await result.current.refreshAll()
      await new Promise((resolve) => setTimeout(resolve))
    })

    expect(
      fetchMock.mock.calls.filter(([input]) => input === "/api/user-key-status")
    ).toHaveLength(2)
    expect(result.current.userKeyStatus.openrouter).toBe(true)
    expect(result.current.models.every((model) => model.accessible)).toBe(true)
  })

  it("keeps the last catalog metadata when a provider refresh fails", async () => {
    fetchMock.mockImplementation(async (input) => {
      if (input === "/api/user-key-status")
        return Response.json({ openrouter: false })
      if (input === "/api/models")
        return Response.json({ error: "Unavailable" }, { status: 503 })
      throw new Error(`Unexpected request: ${String(input)}`)
    })
    const { result } = renderModelProvider()

    await act(() => result.current.refreshAll())

    expect(result.current.models).toEqual([
      { ...initialModels[0], accessible: true },
      { ...initialModels[1], accessible: false },
    ])
    expect(result.current.catalogStatus).toBe("ready")
  })

  it("normalizes refreshed provider metadata and reapplies Niro access policy", async () => {
    fetchMock.mockImplementation(async (input) => {
      if (input === "/api/user-key-status")
        return Response.json({ openrouter: false })
      if (input === "/api/models")
        return Response.json({
          data: [
            {
              id: freeModelId.slice("openrouter:".length),
              name: "OpenAI: Refreshed model",
              context_length: 200000,
              architecture: {
                input_modalities: ["text", "image"],
                output_modalities: ["text"],
              },
              pricing: { prompt: "0.0000002", completion: "0.0000007" },
              supported_parameters: ["tools", "reasoning"],
              expiration_date: null,
              endpoints: ["/api/v1/chat/completions"],
            },
          ],
        })
      throw new Error(`Unexpected request: ${String(input)}`)
    })
    const { result } = renderModelProvider()

    await act(() => result.current.refreshAll())

    await waitFor(() => expect(result.current.models).toHaveLength(1))
    expect(result.current.models[0]).toMatchObject({
      id: freeModelId,
      name: "Refreshed model",
      contextWindow: 200000,
      inputCost: 0.2,
      outputCost: 0.7,
      vision: true,
      tools: true,
      reasoning: true,
      accessible: true,
      recommended: Boolean(freePolicy.recommended),
    })
    expect(result.current.catalogStatus).toBe("ready")
  })

  it("exposes cold-load failures and recovers after retrying", async () => {
    let shouldFailCatalogRequest = true
    fetchMock.mockImplementation(async (input) => {
      if (input === "/api/user-key-status")
        return Response.json({ openrouter: false })
      if (input === "/api/models") {
        if (shouldFailCatalogRequest) throw new Error("Provider unavailable")
        return Response.json({
          data: [
            {
              id: freeModelId.slice("openrouter:".length),
              name: "OpenAI: Recovered model",
              context_length: 200000,
              architecture: {
                input_modalities: ["text"],
                output_modalities: ["text"],
              },
              pricing: { prompt: "0.0000001", completion: "0.0000005" },
              supported_parameters: ["tools"],
            },
          ],
        })
      }
      throw new Error(`Unexpected request: ${String(input)}`)
    })
    const { result } = renderModelProvider(null)

    expect(result.current.catalogStatus).toBe("loading")
    expect(result.current.models).toEqual([])

    await waitFor(() => expect(result.current.catalogStatus).toBe("error"))
    expect(result.current.models).toEqual([])

    shouldFailCatalogRequest = false
    await act(() => result.current.refreshAll())

    await waitFor(() => expect(result.current.catalogStatus).toBe("ready"))
    expect(result.current.models).toEqual([
      expect.objectContaining({
        id: freeModelId,
        name: "Recovered model",
        accessible: true,
      }),
    ])
  })
})
