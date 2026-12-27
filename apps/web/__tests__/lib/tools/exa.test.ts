// @vitest-environment node

import { getExaTools } from "@/lib/tools/exa"
import { asSchema } from "ai"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const url = "https://example.org/releases"
const query = "What changed in version 2?"
const requests: unknown[] = []
let results: unknown[]

beforeEach(() => {
  requests.length = 0
  results = []
  vi.stubEnv("EXA_API_KEY", "test-key")
  vi.stubGlobal("fetch", async (endpoint: string, init: RequestInit) => {
    requests.push({ endpoint, body: JSON.parse(String(init.body)) })
    return Response.json({ results })
  })
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

async function runTool(name: string, input: unknown) {
  const tool = getExaTools()[name]
  const parsed = await asSchema(tool.inputSchema).validate?.(input)
  if (!parsed || !tool.execute) throw new Error("Tool unavailable")
  if (!parsed.success) throw parsed.error
  return tool.execute(parsed.value, { toolCallId: "search", messages: [] })
}

it("returns relevant excerpts and dates instead of the start of a page", async () => {
  results = [
    {
      url,
      title: "Notes",
      publishedDate: "2026-10-05",
      text: "Navigation",
      highlights: ["New release", "Bug fixes"],
    },
  ]
  expect(await runTool("webSearch", { query })).toEqual([
    {
      url,
      title: "Notes",
      publishedAt: "2026-10-05",
      snippet: "New release\nBug fixes",
    },
  ])
  expect(requests).toEqual([
    {
      endpoint: "https://api.exa.ai/search",
      body: {
        query,
        type: "auto",
        numResults: 8,
        contents: { highlights: true },
      },
    },
  ])
})

it("can request live pages during research and follow-up reads", async () => {
  await runTool("webSearch", { query, mode: "deep", fresh: true })
  results = [{ url, text: "New content" }]
  expect(
    await runTool("getWebContents", { urls: [url], fresh: true, maxChars: 3 })
  ).toEqual([{ url, title: url, text: "New" }])
  expect(requests).toMatchObject([
    { body: { type: "deep", contents: { highlights: true, maxAgeHours: 0 } } },
    {
      endpoint: "https://api.exa.ai/contents",
      body: { urls: [url], maxAgeHours: 0 },
    },
  ])
})

it("rejects unsupported search modes before contacting Exa", async () => {
  await expect(runTool("webSearch", { query, mode: "other" })).rejects.toThrow()
  expect(requests).toHaveLength(0)
})

it("rejects a malformed provider response instead of reporting no matches", async () => {
  results = [{ url, highlights: "invalid" }]
  await expect(runTool("webSearch", { query })).rejects.toThrow()
})

it("keeps valid international domains and IP addresses in mixed result sets", async () => {
  const urls = [url, "https://例子.中国/", "https://1.1.1.1/"]
  results = urls.map((url) => ({ url }))
  expect(await runTool("webSearch", { query })).toMatchObject(results)
  expect(await runTool("getWebContents", { urls })).toMatchObject(results)
})

it("rejects non-web addresses in page requests", async () => {
  await expect(
    runTool("getWebContents", { urls: ["file:///etc/example"] })
  ).rejects.toThrow()
  expect(requests).toHaveLength(0)
})
