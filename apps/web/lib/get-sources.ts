import { isWebAddress } from "@/lib/site-address"
import { isStaticToolUIPart, type UIMessage } from "ai"
import { z } from "zod"

export type Source = { url: string; title?: string }

const sourceSchema = z.object({
  url: z.string().trim().refine(isWebAddress),
  title: z.string().optional().catch(undefined),
})

function getResultPages(part: UIMessage["parts"][number]): unknown[] {
  if (part.type === "source-url") return [part]
  if (
    !isStaticToolUIPart(part) ||
    part.type === "tool-generateImage" ||
    part.state !== "output-available"
  ) {
    return []
  }
  return Array.isArray(part.output) ? part.output : [part.output]
}

export function getSources(parts: UIMessage["parts"] | undefined): Source[] {
  const sources = new Map<string, Source>()
  for (const page of (parts ?? []).flatMap(getResultPages)) {
    const source = sourceSchema.safeParse(page).data
    if (source && !sources.get(source.url)?.title) {
      sources.set(source.url, source)
    }
  }
  return [...sources.values()]
}
