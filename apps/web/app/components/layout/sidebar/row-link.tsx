import Link from "next/link"
import type { ReactNode } from "react"

type RowLinkProps = {
  href: string
  name: string
  children?: ReactNode
  icon?: ReactNode
  isCurrent: boolean
  onNavigate?: () => void
}

export function RowLink({
  href,
  name,
  children,
  icon,
  isCurrent,
  onNavigate,
}: RowLinkProps): React.JSX.Element {
  return (
    <Link
      href={href}
      prefetch
      title={name}
      aria-current={isCurrent ? "page" : undefined}
      className="block rounded-md"
      onNavigate={onNavigate}
    >
      <span className="flex h-9 items-center gap-2 overflow-hidden mask-r-from-80% mask-r-to-85% px-2 whitespace-nowrap">
        {icon}
        {children ?? name}
      </span>
    </Link>
  )
}
