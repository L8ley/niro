import type { ReactNode } from "react"
import { z } from "zod"

const webResultsSchema = z
  .array(
    z.object({
      url: z.string().min(1),
      title: z.string().nullish(),
      snippet: z.string().nullish(),
      text: z.string().nullish(),
      summary: z.string().nullish(),
    })
  )
  .min(1)

const connectorResultSchema = z.object({
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
})

const describedResultSchema = z.object({
  title: z.string().optional().catch(undefined),
  html_url: z.string().optional().catch(undefined),
})

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function unwrapConnectorResult(output: unknown): unknown {
  const result = connectorResultSchema.safeParse(output).data
  if (!result) return output
  const text = result.content.find((entry) => entry.type === "text")?.text
  return text && parseJson(text)
}

function isBlank(value: unknown): boolean {
  if (value === undefined || value === null) return true
  if (typeof value === "string") return !value.trim()
  return typeof value === "object" && Object.keys(value).length === 0
}

function ResultLink({
  href,
  children,
}: {
  href: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="block truncate underline-offset-4 hover:underline"
    >
      {children}
    </a>
  )
}

function WebResults({
  pages,
}: {
  pages: z.infer<typeof webResultsSchema>
}): React.JSX.Element {
  return (
    <ul className="divide-y">
      {pages.map(({ url, title, snippet, text, summary }, index) => (
        <li key={index} className="space-y-1 py-3 first:pt-0 last:pb-0">
          <ResultLink href={url}>{title || url}</ResultLink>
          <div className="text-muted-foreground truncate font-mono text-xs">
            {url}
          </div>
          <p className="line-clamp-2">{snippet || text || summary}</p>
        </li>
      ))}
    </ul>
  )
}

export function ToolOutput({ output }: { output: unknown }): React.JSX.Element {
  const result = unwrapConnectorResult(output)
  if (isBlank(result)) {
    return <p className="text-muted-foreground">The tool returned nothing.</p>
  }
  if (typeof result !== "object") {
    return <p className="break-words whitespace-pre-wrap">{String(result)}</p>
  }

  const pages = webResultsSchema.safeParse(result).data
  if (pages) return <WebResults pages={pages} />

  const { title, html_url } = describedResultSchema.safeParse(result).data ?? {}
  return (
    <div className="space-y-2">
      {title && <p className="font-medium">{title}</p>}
      {html_url && <ResultLink href={html_url}>{html_url}</ResultLink>}
      <pre className="font-mono text-xs break-words whitespace-pre-wrap">
        {JSON.stringify(result, null, 2)}
      </pre>
    </div>
  )
}
