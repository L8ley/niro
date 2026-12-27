import { isWebAddress } from "@/lib/site-address"
import { tool, type ToolSet } from "ai"
import { z } from "zod"

const EXA_API_URL = "https://api.exa.ai"
const LIVE_PAGE_AGE_HOURS = 0
const DEFAULT_RESULT_COUNT = 8
const MAX_RESULT_COUNT = 25
const DEFAULT_PAGE_CHARS = 8000
const MAX_PAGE_CHARS = 200000
const MAX_PAGE_COUNT = 10

const fresh = z
  .boolean()
  .optional()
  .describe(
    "Request a live copy for time-sensitive facts such as current prices, availability or the latest release. Omit for stable facts."
  )

const webUrl = z.string().trim().refine(isWebAddress)
const page = z.object({
  url: webUrl,
  title: z.string().nullish(),
})

const searchResponse = z.object({
  results: z.array(
    page.extend({
      highlights: z.array(z.string()).nullish(),
      publishedDate: z.string().nullish(),
    })
  ),
})
const contentsResponse = z.object({
  results: z.array(page.extend({ text: z.string().nullish() })),
})

async function requestExa(
  endpoint: "search" | "contents",
  body: Record<string, unknown>,
  signal?: AbortSignal
): Promise<unknown> {
  const apiKey = process.env.EXA_API_KEY
  if (!apiKey) throw new Error("Missing EXA_API_KEY")
  const response = await fetch(`${EXA_API_URL}/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": apiKey },
    body: JSON.stringify(body),
    signal,
  })
  if (!response.ok) {
    throw new Error(`Exa ${endpoint} failed: ${response.status}`)
  }
  return response.json()
}

const exaSearchTool = tool({
  description: "Search the web for sources and excerpts relevant to the query.",
  inputSchema: z.object({
    query: z.string().trim().min(3),
    numResults: z.number().int().min(1).max(MAX_RESULT_COUNT).optional(),
    mode: z
      .enum(["auto", "deep"])
      .optional()
      .describe(
        "Use auto for ordinary lookups, including recent facts. Use deep only for multi-step research that requires comparing evidence across sources."
      ),
    fresh,
  }),
  execute: async (
    { query, numResults = DEFAULT_RESULT_COUNT, mode = "auto", fresh },
    { abortSignal }
  ) => {
    const response = await requestExa(
      "search",
      {
        query,
        type: mode,
        numResults,
        contents: {
          highlights: true,
          maxAgeHours: fresh ? LIVE_PAGE_AGE_HOURS : undefined,
        },
      },
      abortSignal
    )

    return searchResponse
      .parse(response)
      .results.map(({ url, title, highlights, publishedDate }) => ({
        url,
        title: title || url,
        snippet: highlights?.join("\n"),
        publishedAt: publishedDate ?? undefined,
      }))
  },
})

const exaGetContentsTool = tool({
  description: "Fetch the full text of specific web pages.",
  inputSchema: z.object({
    urls: z.array(webUrl).min(1).max(MAX_PAGE_COUNT),
    maxChars: z
      .number()
      .int()
      .positive()
      .max(MAX_PAGE_CHARS)
      .default(DEFAULT_PAGE_CHARS)
      .describe("Maximum characters per page"),
    fresh,
  }),
  execute: async ({ urls, maxChars, fresh }, { abortSignal }) => {
    const response = await requestExa(
      "contents",
      {
        urls,
        text: { maxCharacters: maxChars },
        maxAgeHours: fresh ? LIVE_PAGE_AGE_HOURS : undefined,
      },
      abortSignal
    )

    return contentsResponse
      .parse(response)
      .results.map(({ url, title, text }) => ({
        url,
        title: title || url,
        text: text?.slice(0, maxChars),
      }))
  },
})

export function getExaTools(): ToolSet {
  return {
    webSearch: exaSearchTool,
    getWebContents: exaGetContentsTool,
  }
}
