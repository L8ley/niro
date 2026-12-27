"use client"

import { SiteIcon } from "@/components/common/site-icon"
import { getSiteName, isWebAddress } from "@/lib/site-address"
import { cn } from "@/lib/utils"
import { code } from "@streamdown/code"
import {
  isValidElement,
  useEffect,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react"
import remarkBreaks from "remark-breaks"
import remarkGfm from "remark-gfm"
import {
  CodeBlock,
  CodeBlockCopyButton,
  defaultRehypePlugins,
  Streamdown,
  useIsCodeFenceIncomplete,
  type Components,
  type ExtraProps,
  type IconMap,
} from "streamdown"

const COPY_RESULT_SHOWN_MS = 2000
const STREAM_PAUSE_MS = 350
const REMARK_PLUGINS = [remarkGfm, remarkBreaks]
const PLUGINS = { code }
const LOOKS_LIKE_ADDRESS = /^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}([/:?#]\S*)?$/i

function nameAddress(href: string): string {
  if (isWebAddress(href)) return getSiteName(href)
  return href.split("/").filter(Boolean).at(-1) ?? href
}

function getPlainText(node: ReactNode): string {
  if (typeof node === "string") return node
  if (Array.isArray(node)) return node.map(getPlainText).join("")
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return getPlainText(node.props.children)
  }
  return ""
}

function SiteLink({
  href = "",
  children,
}: ComponentProps<"a"> & ExtraProps): React.JSX.Element {
  const text = getPlainText(children).trim()
  // A link that names one address could still go to another.
  const label =
    text && !LOOKS_LIKE_ADDRESS.test(text) ? text : nameAddress(href)

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="not-prose bg-muted text-muted-foreground hover:bg-muted-foreground/30 hover:text-primary inline-flex h-5 max-w-32 items-center gap-1 rounded-full px-1.5 align-middle text-xs transition-colors duration-150"
    >
      {text && isWebAddress(href) && text !== getSiteName(href) && (
        <SiteIcon url={href} size={14} />
      )}
      <span className="truncate">{label}</span>
    </a>
  )
}

function CopyCodeButton(): React.JSX.Element {
  const [result, setResult] = useState<"Copied" | "Couldn't copy">()

  useEffect(() => {
    if (!result) return
    const timer = setTimeout(() => setResult(undefined), COPY_RESULT_SHOWN_MS)
    return () => clearTimeout(timer)
  }, [result])

  return (
    <CodeBlockCopyButton
      onCopy={() => setResult("Copied")}
      onError={() => setResult("Couldn't copy")}
    >
      {result ?? "Copy"}
    </CodeBlockCopyButton>
  )
}

function CodeFence({
  children,
}: ComponentProps<"pre"> & ExtraProps): ReactNode {
  const isIncomplete = useIsCodeFenceIncomplete()
  if (!isValidElement<ComponentProps<"code">>(children)) return children

  const { className, children: source } = children.props
  return (
    <CodeBlock
      code={typeof source === "string" ? source : ""}
      language={className?.match(/language-(\S+)/)?.[1] ?? ""}
      isIncomplete={isIncomplete}
    >
      <CopyCodeButton />
    </CodeBlock>
  )
}

function ImageLink({
  src,
  alt,
}: ComponentProps<"img"> & ExtraProps): ReactNode {
  if (typeof src !== "string") return alt
  if (!isWebAddress(src)) return alt

  return (
    <a
      href={src}
      target="_blank"
      rel="noopener noreferrer"
      className="block w-fit max-w-full wrap-anywhere"
    >
      Open image on {new URL(src).host}
    </a>
  )
}

type MarkdownElement = NonNullable<ExtraProps["node"]>

// Run after raw HTML is parsed, before Streamdown strips scheme-relative hosts.
function normalizeImageSources() {
  function visit(parent: Pick<MarkdownElement, "children">, link?: string) {
    for (const node of parent.children) {
      if (node.type !== "element") continue
      if (node.tagName === "img") {
        const { src } = node.properties
        if (link) {
          // A linked picture already has a destination. Never nest a second action.
          node.tagName = "span"
          node.properties = {}
          node.children = [{ type: "text", value: nameAddress(link) }]
        } else if (typeof src === "string" && src.startsWith("//")) {
          node.properties.src = `https:${src}`
        }
        continue
      }
      const { href } = node.properties
      visit(
        node,
        node.tagName === "a" && typeof href === "string" ? href : link
      )
    }
  }
  return (root: Pick<MarkdownElement, "children">) => visit(root)
}

const REHYPE_PLUGINS = [
  defaultRehypePlugins.raw,
  normalizeImageSources,
  defaultRehypePlugins.sanitize,
  defaultRehypePlugins.harden,
]

// Streamdown keys its parser cache by serialized options, which omit functions.
const USER_MARKUP: ComponentProps<typeof Streamdown>["remarkRehypeOptions"] = {
  allowDangerousHtml: false,
  handlers: {
    html: (_, node: { value: string }) => ({ type: "text", value: node.value }),
  },
}

const COMPONENTS: Components = { a: SiteLink, pre: CodeFence }
const TABLE_ICONS: Partial<IconMap> = {
  CopyIcon: () => "Copy",
  CheckIcon: () => "Copied",
}

type MarkdownProps = {
  children: string
  className?: string
  isStreaming?: boolean
  isUserMessage?: boolean
  components?: Components
}

export function Markdown({
  children,
  className,
  isStreaming = false,
  isUserMessage = false,
  components = COMPONENTS,
}: MarkdownProps): React.JSX.Element {
  const [isPaused, setIsPaused] = useState(false)

  useEffect(() => {
    setIsPaused(false)
    if (!isStreaming) return
    const timer = setTimeout(() => setIsPaused(true), STREAM_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [children, isStreaming])

  return (
    <Streamdown
      className={cn(
        "prose dark:prose-invert text-foreground max-w-none",
        "prose-h1:text-2xl prose-h1:font-semibold",
        "prose-h2:mt-8 prose-h2:mb-3 prose-h2:text-xl prose-h2:font-medium",
        "prose-h3:text-base prose-h3:font-medium",
        "prose-strong:font-medium",
        "[&_[data-streamdown=code-block]]:my-4! [&_[data-streamdown=table-wrapper]]:my-4!",
        className
      )}
      components={{ ...components, img: ImageLink }}
      remarkRehypeOptions={isUserMessage ? USER_MARKUP : undefined}
      rehypePlugins={REHYPE_PLUGINS}
      remarkPlugins={REMARK_PLUGINS}
      remend={{ linkMode: "text-only" }}
      plugins={PLUGINS}
      icons={TABLE_ICONS}
      data-stream-cursor={
        isStreaming ? (isPaused ? "paused" : "steady") : undefined
      }
      isAnimating={isStreaming}
    >
      {children}
    </Streamdown>
  )
}
