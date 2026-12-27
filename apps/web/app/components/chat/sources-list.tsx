"use client"

import { SiteIcon } from "@/components/common/site-icon"
import type { Source } from "@/lib/get-sources"
import { formatUrl, getSiteName } from "@/lib/site-address"
import { Collapsible, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { CollapseCaret, CollapsePanel } from "./collapse"
import { addUTM } from "./utils"

const PREVIEWED_ICONS = 3
const ICON_SIZE_PX = 16

export function SourcesList({
  sources,
}: {
  sources: Source[]
}): React.JSX.Element {
  const unpreviewedCount = sources.length - PREVIEWED_ICONS

  return (
    <Collapsible className="my-4 rounded-md border">
      <CollapsibleTrigger className="hover:bg-accent flex w-full items-center gap-2 rounded-md px-4 py-3 text-sm transition-colors">
        Sources
        <span className="flex -space-x-1">
          {sources.slice(0, PREVIEWED_ICONS).map(({ url }) => (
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
        <ul className="space-y-3 border-t px-4 py-3">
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
      </CollapsePanel>
    </Collapsible>
  )
}
