import { CONNECTOR_ICONS } from "@/components/icons/connectors"
import {
  CONNECTOR_TOOLKITS,
  CONNECTORS,
  type ActivityLabels,
} from "@/lib/connectors/definitions"
import { Globe, ImageSquare, MagnifyingGlass } from "@phosphor-icons/react"

type ToolPresentation = {
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>
  activity: ActivityLabels
}

type ToolDisplay = {
  icon: ToolPresentation["icon"]
  running: string
  done: string
  detail: string | null
}

const BUILT_IN_TOOLS = new Map<string, ToolPresentation>([
  [
    "COMPOSIO_SEARCH_TOOLS",
    {
      icon: MagnifyingGlass,
      activity: [
        "Searching your connected apps",
        "Searched your connected apps",
      ],
    },
  ],
  [
    "webSearch",
    {
      icon: MagnifyingGlass,
      activity: ["Searching the web", "Searched the web"],
    },
  ],
  [
    "getWebContents",
    { icon: Globe, activity: ["Reading a web page", "Read a web page"] },
  ],
  [
    "generateImage",
    {
      icon: ImageSquare,
      activity: ["Generating an image", "Generated an image"],
    },
  ],
])

const DETAIL_KEYS = ["query", "search", "keyword", "name", "title", "prompt"]

function getToolDetail(input?: Record<string, unknown>): string | null {
  for (const key of DETAIL_KEYS) {
    const value = input?.[key]
    if (typeof value === "string" && value.trim()) return value.trim()
  }
  return null
}

// Composio names tools after their toolkit, e.g. GMAIL_FETCH_EMAILS.
function getConnectorPresentation(
  toolName: string
): ToolPresentation | undefined {
  const toolkit = CONNECTOR_TOOLKITS.find((id) =>
    toolName.startsWith(`${id.toUpperCase()}_`)
  )
  if (!toolkit) return undefined
  const { activity, toolActivity } = CONNECTORS[toolkit]
  return {
    icon: CONNECTOR_ICONS[toolkit],
    activity: toolActivity[toolName] ?? activity,
  }
}

export function getToolDisplay(
  toolName: string,
  input?: Record<string, unknown>
): ToolDisplay | null {
  const presentation =
    BUILT_IN_TOOLS.get(toolName) ?? getConnectorPresentation(toolName)
  if (!presentation) return null
  const { icon, activity } = presentation
  const [running, done] =
    toolName === "webSearch" && input?.mode === "deep"
      ? ["Running a deep search", "Completed a deep search"]
      : activity
  return { icon, running, done, detail: getToolDetail(input) }
}
