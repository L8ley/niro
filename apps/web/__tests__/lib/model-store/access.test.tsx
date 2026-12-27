import { ModelProvider, useModelCatalog } from "@/lib/model-store/provider"
import { filterAndSortModels } from "@/lib/model-store/utils"
import { NIRO_MODELS } from "@niro/shared/models/config"
import type { ModelConfig } from "@niro/shared/models/types"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, renderHook } from "@testing-library/react"
import type { PropsWithChildren } from "react"
import { afterEach, expect, it, vi } from "vitest"

vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ user: null, refreshUser: vi.fn() }),
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function createModel(id: string): ModelConfig {
  return {
    id,
    name: id,
    provider: "OpenRouter",
    providerId: "openrouter",
    baseProviderId: "openai",
  }
}

it("shows a signed-out visitor the catalog with only free models open", () => {
  const fetchMock = vi.fn()
  vi.stubGlobal("fetch", fetchMock)
  const queryClient = new QueryClient()
  queryClient.setQueryData(
    ["models"],
    NIRO_MODELS.map(({ id }) => createModel(id))
  )

  const { result } = renderHook(useModelCatalog, {
    wrapper: ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>
        <ModelProvider>{children}</ModelProvider>
      </QueryClientProvider>
    ),
  })

  expect(result.current).toMatchObject({
    catalogStatus: "ready",
    favoriteModels: [],
    userKeyStatus: { openrouter: false },
  })
  expect(
    result.current.models
      .filter(({ accessible }) => accessible)
      .map(({ id }) => id)
  ).toEqual(NIRO_MODELS.filter(({ free }) => free).map(({ id }) => id))
  expect(fetchMock).not.toHaveBeenCalled()
})

it("keeps the model in use listed after the favorites", () => {
  const models = ["in-use", "other", "second", "first"].map(createModel)

  const listed = filterAndSortModels(
    models,
    ["first", "second"],
    "",
    () => false,
    "in-use"
  )

  expect(listed.map(({ id }) => id)).toEqual(["first", "second", "in-use"])
})
