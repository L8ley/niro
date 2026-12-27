"use client"

import { Markdown } from "@/components/common/markdown"
import { SiteIcon } from "@/components/common/site-icon"
import type { Source } from "@/lib/get-sources"
import { formatUrl, getSiteName } from "@/lib/site-address"
import { Collapsible, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { useEffect, useRef, useState } from "react"
import { CollapseCaret, CollapsePanel } from "./collapse"
import { addUTM } from "./utils"

const PREVIEWED_ICONS = 3
const ICON_SIZE_PX = 16

export function AssistantAnswer({
  children,
  sources,
  isStreaming = false,
}: {
  children: string
  sources: Source[]
  isStreaming?: boolean
}): React.JSX.Element {
  const answer = useRef<HTMLDivElement>(null)
  const [citations, setCitations] = useState<Set<string>>()
  const hasSources = sources.length > 0

  useEffect(() => {
    if (isStreaming || !hasSources || !answer.current) return
    // Use the links Markdown actually rendered so code samples don't count.
    const links = answer.current.querySelectorAll<HTMLAnchorElement>("a[href]")
    const addresses = new Set<string>()
    for (const { href, hash } of links) {
      addresses.add(href)
      // Section links also cite the page, but hash routes identify different pages.
      if (hash && !/^#[!/]/.test(hash)) addresses.add(href.split("#")[0])
    }
    setCitations(addresses)
  }, [children, isStreaming, hasSources])

  return (
    <>
      <div ref={answer} className="contents">
        {children.trim() && (
          <Markdown isStreaming={isStreaming}>{children}</Markdown>
        )}
      </div>
      {hasSources && (
        <SourcesList
          sources={sources}
          citations={isStreaming ? undefined : citations}
        />
      )}
    </>
  )
}

export function SourcesList({
  sources,
  citations,
}: {
  sources: Source[]
  citations?: Set<string>
}): React.JSX.Element {
  const cited: Source[] = []
  const other: Source[] = []
  for (const source of sources) {
    if (citations?.has(new URL(source.url).href)) cited.push(source)
    else other.push(source)
  }
  const unpreviewedCount = sources.length - PREVIEWED_ICONS

  return (
    <Collapsible className="my-4 rounded-md border">
      <CollapsibleTrigger className="hover:bg-accent flex w-full items-center gap-2 rounded-md px-4 py-3 text-sm transition-colors">
        Sources
        <span className="flex -space-x-1">
          {[...cited, ...other].slice(0, PREVIEWED_ICONS).map(({ url }) => (
            <SiteIcon key={url} url={url} size={ICON_SIZE_PX} />
          ))}
        </span>
        {unpreviewedCount > 0 && (
          <span className="text-muted-foreground text-xs">
            +{unpreviewedCount}
          </span>
        )}
        <CollapseCaret className="ml-auto" />
      </CollapsibleTrigger>
      <CollapsePanel>
        {cited.length > 0 && (
          <SourceGroup label="Cited in answer" sources={cited} />
        )}
        {other.length > 0 && (
          <SourceGroup
            label={cited.length ? "Other results" : "Results"}
            sources={other}
          />
        )}
      </CollapsePanel>
    </Collapsible>
  )
}

function SourceGroup({
  label,
  sources,
}: {
  label: string
  sources: Source[]
}): React.JSX.Element {
  return (
    <div className="space-y-3 border-t px-4 py-3">
      <p className="text-muted-foreground text-xs font-medium">{label}</p>
      <ul aria-label={label} className="space-y-3">
        {sources.map(({ url, title }) => (
          <li key={url} className="flex items-start gap-2 text-sm">
            <SiteIcon url={url} size={ICON_SIZE_PX} className="mt-0.5" />
            <div className="min-w-0">
              <a
                href={addUTM(url)}
                target="_blank"
                rel="noopener noreferrer"
                className="block truncate hover:underline"
              >
                {title?.trim() || getSiteName(url)}
              </a>
              <div className="text-muted-foreground truncate text-xs">
                {formatUrl(url)}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
