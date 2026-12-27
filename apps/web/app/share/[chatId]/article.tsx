import { getSources } from "@/app/components/chat/get-sources"
import { SourcesList } from "@/app/components/chat/sources-list"
import { Markdown } from "@/components/common/markdown"
import { NiroIcon } from "@/components/icons/niro"
import { buttonVariants } from "@/components/ui/button"
import { APP_NAME } from "@/lib/config"
import { getTextFromParts } from "@/lib/message-utils"
import { cn } from "@/lib/utils"
import type { Tables } from "@niro/shared/database.types"
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr"
import type { UIMessage } from "ai"
import Link from "next/link"

type SharedMessage = Pick<
  Tables<"messages">,
  "id" | "role" | "content" | "parts"
>

type ArticleProps = {
  date: string
  title: string
  subtitle: string
  messages: SharedMessage[]
}

export default function Article({
  date,
  title,
  subtitle,
  messages,
}: ArticleProps): React.JSX.Element {
  const createdAt = new Date(date)

  return (
    <>
      <TopBar />
      {/* pt-28 clears the bar and the fade below it, which would hide the date. */}
      <main className="mx-auto max-w-3xl px-4 pt-28 pb-12 break-words md:pb-24 lg:pt-24">
        <header className="mb-20 text-center">
          <time
            dateTime={createdAt.toISOString().slice(0, 10)}
            className="mb-8 block text-sm font-medium"
          >
            {createdAt.toLocaleDateString("en-US", { dateStyle: "long" })}
          </time>
          <h1 className="mb-4 text-4xl font-medium tracking-tight md:text-5xl">
            {title}
          </h1>
          <p className="text-lg">{subtitle}</p>
        </header>
        <div className="flex flex-col gap-4">
          {messages.map((message) => {
            const parts = message.parts as UIMessage["parts"] | null
            const text =
              (parts ? getTextFromParts(parts) : message.content) ?? ""

            if (message.role === "user") {
              return (
                <div
                  key={message.id}
                  className="max-w-[min(65ch,100%)] self-end rounded-lg bg-blue-600 p-2 text-white"
                >
                  <Markdown
                    isUserMessage
                    className="prose-headings:text-current prose-strong:text-current prose-blockquote:text-current text-current marker:text-current"
                  >
                    {text}
                  </Markdown>
                </div>
              )
            }

            const sources = getSources(parts ?? undefined)
            return (
              <div key={message.id} className="p-2">
                <Markdown>{text}</Markdown>
                {sources.length > 0 && <SourcesList sources={sources} />}
              </div>
            )
          })}
        </div>
      </main>
      <AskLink />
    </>
  )
}

function TopBar(): React.JSX.Element {
  return (
    <header className="bg-background h-app-header fixed inset-x-0 top-0 z-50 lg:bg-transparent">
      <div className="bg-background h-app-header pointer-events-none absolute inset-x-0 top-full mask-b-from-0% backdrop-blur-xl lg:hidden" />
      <div className="relative mx-auto flex h-full max-w-6xl items-center px-4 sm:px-6 lg:px-8">
        <Link href="/" aria-label={APP_NAME}>
          <NiroIcon aria-hidden className="size-25" />
        </Link>
      </div>
    </header>
  )
}

function AskLink(): React.JSX.Element {
  return (
    <Link
      href="/"
      className={cn(
        buttonVariants({ variant: "outline" }),
        "group text-muted-foreground hover:bg-background hover:text-muted-foreground fixed inset-x-0 bottom-6 z-40 mx-auto h-12 w-fit rounded-full pr-2 pl-4 transition-transform hover:scale-102 active:scale-98"
      )}
    >
      Ask {APP_NAME}
      <span className="flex size-8 items-center justify-center rounded-full bg-black/20 text-white transition-colors group-hover:bg-black/30">
        <ArrowUpRight aria-hidden />
      </span>
    </Link>
  )
}
