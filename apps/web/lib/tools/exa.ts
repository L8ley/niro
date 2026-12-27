import { tool, type ToolSet } from "ai"
import { z } from "zod"

// Minimal Exa Search toolset
// Docs: https://docs.exa.ai/reference/search, https://docs.exa.ai/reference/get-contents

const EXA_API_URL = "https://api.exa.ai"

const getApiKey = () => {
  const key = process.env.EXA_API_KEY
  if (!key) {
    throw new Error(
      "Missing EXA_API_KEY. Add EXA_API_KEY to your environment to enable Exa tools."
    )
  }
  return key
}

const exaSearchTool = tool({
  description:
    "Search the web with Exa and return relevant results. Optionally include extracted text.",
  inputSchema: z.object({
    query: z.string().min(3, "Query must be at least 3 characters"),
    numResults: z
      .number()
      .int()
      .min(1)
      .max(25)
      .optional()
      .describe("Number of results to return, up to 25"),
    text: z
      .boolean()
      .default(true)
      .describe("If true, Exa returns extracted text snippets"),
  }),
  execute: async ({ query, numResults = 8, text }) => {
    const apiKey = getApiKey()

    const res = await fetch(`${EXA_API_URL}/search`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify({ query, text, numResults }),
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => "")
      throw new Error(`Exa search failed: ${res.status} ${errText}`)
    }

    const data = (await res.json()) as {
      results?: Array<{
        title?: string
        url: string
        summary?: string
        text?: string
        publishedDate?: string
      }>
    }

    const items = (data.results || []).map((r) => ({
      title: r.title || r.url,
      url: r.url,
      summary: r.summary || undefined,
      snippet: r.text ? r.text.slice(0, 1200) : undefined,
      publishedAt: r.publishedDate || undefined,
    }))

    return items
  },
})

const exaGetContentsTool = tool({
  description:
    "Fetch and extract the main text contents for one or more URLs using Exa.",
  inputSchema: z.object({
    urls: z.array(z.string().url()).min(1).max(10),
    maxChars: z
      .number()
      .int()
      .positive()
      .max(200000)
      .default(8000)
      .describe("Truncate extracted text to this many characters"),
  }),
  execute: async ({ urls, maxChars }) => {
    const apiKey = getApiKey()

    const res = await fetch(`${EXA_API_URL}/contents`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify({ urls, text: true }),
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => "")
      throw new Error(`Exa get-contents failed: ${res.status} ${errText}`)
    }

    const data = (await res.json()) as {
      results?: Array<{
        url: string
        title?: string
        text?: string
      }>
    }

    const items = (data.results || []).map((r) => ({
      url: r.url,
      title: r.title || r.url,
      text: (r.text || "").slice(0, maxChars),
    }))

    return items
  },
})

export function getExaTools(): ToolSet {
  return {
    webSearch: exaSearchTool,
    getWebContents: exaGetContentsTool,
  }
}
