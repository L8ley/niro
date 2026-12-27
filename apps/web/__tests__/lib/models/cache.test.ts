// @vitest-environment node

import { AsyncLocalStorage } from "node:async_hooks"
import { randomUUID } from "node:crypto"
import {
  MODEL_CATALOG_REVALIDATE_SECONDS,
  MODEL_DEFAULT,
} from "@niro/shared/models/config"
import type { WorkStore } from "next/dist/server/app-render/work-async-storage.external"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.stubGlobal("AsyncLocalStorage", AsyncLocalStorage)

const { IncrementalCache } =
  await import("next/dist/server/lib/incremental-cache")
const { workAsyncStorage } =
  await import("next/dist/server/app-render/work-async-storage.external")
const { AfterContext } = await import("next/dist/server/after/after-context")
const { nodeFs } = await import("next/dist/server/lib/node-fs-methods")
const { getModelInfo, getModels } = await import("@/lib/models")

function upstreamModel() {
  return {
    id: MODEL_DEFAULT.slice("openrouter:".length),
    name: "OpenAI: GPT-6 Luna",
    context_length: 1050000,
    pricing: { prompt: "0.0000001", completion: "0.0000005" },
    architecture: {
      input_modalities: ["text", "image"],
      output_modalities: ["text"],
    },
    supported_parameters: ["tools", "reasoning"],
    expiration_date: null,
    endpoints: ["/api/v1/chat/completions"],
  }
}

let incrementalCache: InstanceType<typeof IncrementalCache>
const fetchCatalog = vi.fn<typeof fetch>()

async function requestModels() {
  const store: WorkStore = {
    isStaticGeneration: false,
    page: "/api/models/route",
    route: "/api/models",
    incrementalCache,
    afterContext: new AfterContext({
      waitUntil: undefined,
      onClose: (callback) => callback(),
      onTaskError: undefined,
    }),
    previouslyRevalidatedTags: [],
    refreshTagsByCacheKind: new Map(),
    shouldTrackFetchMetrics: false,
    buildId: "catalog-test",
    cacheComponentsEnabled: false,
    dev: false,
    runInCleanSnapshot: (callback, ...args) => callback(...args),
  }
  const models = await workAsyncStorage.run(store, getModels)
  await Promise.all(Object.values(store.pendingRevalidates ?? {}))
  return models
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "performance"] })
  incrementalCache = new IncrementalCache({
    dev: false,
    fs: nodeFs,
    serverDistDir: "/private/tmp/niro-catalog-cache-tests/server",
    requestHeaders: {},
    flushToDisk: false,
    maxMemoryCacheSize: 1_000_000,
    fetchCacheKeyPrefix: randomUUID(),
    getPrerenderManifest: () => ({
      version: 4,
      routes: {},
      dynamicRoutes: {},
      notFoundRoutes: [],
      preview: {
        previewModeId: "test",
        previewModeSigningKey: "test",
        previewModeEncryptionKey: "test",
      },
    }),
  })
  fetchCatalog.mockReset()
  fetchCatalog.mockImplementation(async () =>
    Response.json({ data: [upstreamModel()] })
  )
  vi.stubGlobal("fetch", fetchCatalog)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("persistent model catalog cache", () => {
  it("shares validated metadata across requests without refetching fresh data", async () => {
    const initial = await requestModels()
    fetchCatalog.mockImplementation(async () => Response.json({ data: [] }))

    expect(await requestModels()).toEqual(initial)
    expect(initial).toEqual([
      expect.objectContaining({ id: MODEL_DEFAULT, inputCost: 0.1 }),
    ])
    expect(fetchCatalog).toHaveBeenCalledTimes(1)
  })

  it.each(["http", "malformed", "empty", "network"])(
    "retains the last valid catalog after a %s refresh failure and recovers on retry",
    async (failure) => {
      const initial = await requestModels()
      vi.advanceTimersByTime((MODEL_CATALOG_REVALIDATE_SECONDS + 1) * 1000)
      const errorLog = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined)
      fetchCatalog.mockImplementation(async () => {
        if (failure === "http")
          return new Response("Unavailable", { status: 503 })
        if (failure === "network") throw new Error("Connection lost")
        if (failure === "empty") return Response.json({ data: [] })
        return Response.json({
          data: [
            {
              ...upstreamModel(),
              pricing: { prompt: "invalid", completion: "0" },
            },
          ],
        })
      })

      expect(await requestModels()).toEqual(initial)
      expect(errorLog).toHaveBeenCalled()

      fetchCatalog.mockImplementation(async () =>
        Response.json({
          data: [
            {
              ...upstreamModel(),
              pricing: { prompt: "0.0000002", completion: "0.0000008" },
            },
          ],
        })
      )
      expect(await requestModels()).toEqual(initial)
      expect(await requestModels()).toEqual([
        expect.objectContaining({
          id: MODEL_DEFAULT,
          inputCost: 0.2,
          outputCost: 0.8,
        }),
      ])
    }
  )

  it("propagates a cold failure and retries instead of caching an empty fallback", async () => {
    fetchCatalog.mockImplementationOnce(
      async () => new Response("Unavailable", { status: 503 })
    )
    await expect(requestModels()).rejects.toThrow(
      "OpenRouter catalog request failed: 503"
    )
    expect(await requestModels()).toHaveLength(1)
  })

  it("ignores unconfigured router entries with variable prices", async () => {
    fetchCatalog.mockImplementation(async () =>
      Response.json({
        data: [
          upstreamModel(),
          {
            id: "openrouter/auto",
            pricing: { prompt: "-1", completion: "-1" },
          },
        ],
      })
    )
    expect(await requestModels()).toEqual([
      expect.objectContaining({ id: MODEL_DEFAULT }),
    ])
    expect(await getModelInfo("openrouter:unapproved/model")).toBeUndefined()
  })
})
