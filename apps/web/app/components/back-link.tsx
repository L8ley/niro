import { ArrowLeft } from "@phosphor-icons/react/dist/ssr"
import Link from "next/link"

export function BackLink(): React.JSX.Element {
  return (
    <Link
      href="/"
      prefetch
      aria-label="Back to chat"
      className="hover:bg-muted inline-flex items-center gap-3 rounded-md px-2 py-1 text-sm transition-colors"
    >
      <ArrowLeft aria-hidden className="size-5" />
      <span className="hidden sm:inline">Back to Chat</span>
    </Link>
  )
}
