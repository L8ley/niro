import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import {
  CheckCircle,
  Nut,
  SpinnerGap,
  Wrench,
  XCircle,
} from "@phosphor-icons/react"
import { Collapsible, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import {
  getToolName,
  isStaticToolUIPart,
  type ToolUIPart,
  type UIMessage,
} from "ai"
import { z } from "zod"
import { CollapseCaret, CollapsePanel, useOpenWhileStreaming } from "./collapse"
import { getToolDisplay } from "./tool-display"
import { ToolOutput } from "./tool-output"

const STATES_IN_ORDER: ToolUIPart["state"][] = [
  "input-streaming",
  "input-available",
  "approval-requested",
  "approval-responded",
  "output-denied",
  "output-error",
  "output-available",
]

const PROGRESS = {
  running: {
    label: "Running",
    icon: SpinnerGap,
    iconClassName: "animate-spin motion-reduce:animate-none",
    className:
      "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300",
  },
  failed: {
    label: "Error",
    icon: XCircle,
    iconClassName: undefined,
    className:
      "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300",
  },
  done: {
    label: "Completed",
    icon: CheckCircle,
    iconClassName: undefined,
    className:
      "border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950/50 dark:text-green-300",
  },
}

const inputSchema = z.record(z.string(), z.unknown())

function getProgress(state: ToolUIPart["state"]): keyof typeof PROGRESS {
  if (state === "output-available") return "done"
  if (state === "output-error" || state === "output-denied") return "failed"
  return "running"
}

function getLatestCalls(parts: UIMessage["parts"]): ToolUIPart[] {
  const calls = new Map<string, ToolUIPart>()
  for (const part of parts) {
    if (!isStaticToolUIPart(part) || part.type === "tool-generateImage")
      continue
    const known = calls.get(part.toolCallId)
    if (
      !known ||
      STATES_IN_ORDER.indexOf(part.state) >=
        STATES_IN_ORDER.indexOf(known.state)
    ) {
      calls.set(part.toolCallId, part)
    }
  }
  return [...calls.values()]
}

function ProgressBadge({
  progress,
}: {
  progress: keyof typeof PROGRESS
}): React.JSX.Element {
  const { label, icon: Icon, iconClassName, className } = PROGRESS[progress]
  return (
    <Badge variant="outline" className={cn("rounded-full", className)}>
      <Icon aria-hidden className={iconClassName} />
      {label}
    </Badge>
  )
}

function ToolSection({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="space-y-1">
      <div className="text-muted-foreground text-xs font-medium">{title}</div>
      {children}
    </div>
  )
}

function ToolCard({
  call,
  isStreaming,
}: {
  call: ToolUIPart
  isStreaming: boolean
}): React.JSX.Element {
  const name = getToolName(call)
  const input = inputSchema.safeParse(call.input).data ?? {}
  const progress = getProgress(call.state)
  const display = getToolDisplay(name, input)
  const Icon = display?.icon ?? Wrench

  return (
    <Collapsible
      className={cn(
        "rounded-md border",
        isStreaming &&
          "transition-[opacity,translate] duration-200 motion-reduce:transition-none starting:translate-y-2 starting:opacity-0"
      )}
    >
      <CollapsibleTrigger className="hover:bg-accent flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors">
        <Icon aria-hidden className="text-muted-foreground size-4 shrink-0" />
        {display ? (
          <span className="truncate">
            {progress === "done" ? display.done : display.running}
          </span>
        ) : (
          <span className="truncate font-mono">{name}</span>
        )}
        {display?.detail && (
          <span className="text-muted-foreground max-w-56 truncate">
            “{display.detail}”
          </span>
        )}
        <ProgressBadge progress={progress} />
        <CollapseCaret className="ml-auto" />
      </CollapsibleTrigger>
      <CollapsePanel>
        <div className="space-y-3 border-t p-3 text-sm">
          {Object.keys(input).length > 0 && (
            <ToolSection title="Input">
              <dl className="font-mono text-xs">
                {Object.entries(input).map(([key, value]) => (
                  <div key={key} className="flex gap-1.5">
                    <dt className="text-muted-foreground shrink-0">{key}:</dt>
                    <dd className="min-w-0 break-words whitespace-pre-wrap">
                      {typeof value === "string"
                        ? value
                        : JSON.stringify(value)}
                    </dd>
                  </div>
                ))}
              </dl>
            </ToolSection>
          )}
          {progress !== "running" && (
            <ToolSection title={progress === "failed" ? "Error" : "Output"}>
              <div className="max-h-60 overflow-y-auto rounded-md border p-3">
                {progress === "failed" ? (
                  <p className="text-destructive break-words whitespace-pre-wrap">
                    {call.errorText || "The tool failed."}
                  </p>
                ) : (
                  <ToolOutput output={call.output} />
                )}
              </div>
            </ToolSection>
          )}
          <div className="text-muted-foreground font-mono text-xs break-all">
            {name} {call.toolCallId}
          </div>
        </div>
      </CollapsePanel>
    </Collapsible>
  )
}

// One call and several share the same tree, so the first card keeps its state
// when a second one arrives and the header appears above it.
export function ToolInvocation({
  toolInvocations,
  isStreaming = false,
}: {
  toolInvocations: UIMessage["parts"]
  isStreaming?: boolean
}): React.JSX.Element | null {
  const [isOpen, setIsOpen] = useOpenWhileStreaming(isStreaming)
  const calls = getLatestCalls(toolInvocations)
  if (calls.length === 0) return null
  const isGroup = calls.length > 1

  return (
    <Collapsible
      open={isOpen || !isGroup}
      onOpenChange={setIsOpen}
      className={cn("mb-10", isGroup && "rounded-md border")}
    >
      {isGroup && (
        <CollapsibleTrigger
          className={cn(
            "hover:bg-accent flex h-10 w-full items-center gap-2 overflow-hidden rounded-md px-3 text-sm transition-[height,opacity,background-color] duration-200 motion-reduce:transition-none",
            isStreaming && "starting:h-0 starting:opacity-0"
          )}
        >
          <Nut aria-hidden className="text-muted-foreground size-4 shrink-0" />
          Tools executed
          <Badge variant="secondary" className="rounded-full">
            {calls.length}
          </Badge>
          <CollapseCaret className="ml-auto" />
        </CollapsibleTrigger>
      )}
      <CollapsePanel>
        <div className={cn("space-y-2", isGroup && "p-3")}>
          {calls.map((call) => (
            <ToolCard
              key={call.toolCallId}
              call={call}
              isStreaming={isStreaming}
            />
          ))}
        </div>
      </CollapsePanel>
    </Collapsible>
  )
}
