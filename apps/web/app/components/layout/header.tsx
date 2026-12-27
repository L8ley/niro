"use client"

import { DialogAuth } from "@/app/components/chat/dialog-auth"
import { HistoryTrigger } from "@/app/components/history/history-trigger"
import { NiroIcon } from "@/components/icons/niro"
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler"
import { buttonVariants } from "@/components/ui/button"
import { TooltipContent } from "@/components/ui/tooltip"
import { APP_NAME } from "@/lib/config"
import { useBreakpoint } from "@/lib/hooks/use-breakpoint"
import { useKeyShortcut } from "@/lib/hooks/use-key-shortcut"
import { useUser } from "@/lib/user-store/provider"
import { cn } from "@/lib/utils"
import { Info, NotePencil } from "@phosphor-icons/react"
import { Tooltip, TooltipTrigger } from "@ui-sdk/react/tooltip"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Suspense } from "react"
import { AppInfoTrigger } from "./app-info/app-info-trigger"
import { DialogPublish } from "./dialog-publish"
import { HeaderSidebarTrigger } from "./header-sidebar-trigger"
import { PremiumButton } from "./premium-button"
import { UserMenu } from "./user-menu"

export function Header({
  hasSidebar,
}: {
  hasSidebar: boolean
}): React.JSX.Element {
  const { user } = useUser()
  const isPhone = useBreakpoint(768)

  return (
    <header className="h-app-header pointer-events-none fixed inset-x-0 top-0 z-50 flex items-center justify-between px-4 sm:px-6 lg:px-8">
      <div className="flex items-center gap-2 *:pointer-events-auto">
        <Link href="/" aria-label={APP_NAME} className="-ml-0.5 lg:-ml-2.5">
          <NiroIcon aria-hidden className="size-16 sm:size-25" />
        </Link>
        {isPhone && hasSidebar && <HeaderSidebarTrigger />}
      </div>
      <div className="flex items-center gap-2 *:pointer-events-auto">
        {user ? <MemberActions hasSidebar={hasSidebar} /> : <GuestActions />}
      </div>
    </header>
  )
}

function MemberActions({ hasSidebar }: { hasSidebar: boolean }) {
  return (
    <>
      <DialogPublish />
      <NewChatLink />
      {!hasSidebar && <HistoryTrigger />}
      <div className="hidden items-center gap-2 sm:flex">
        <PremiumButton />
        <AnimatedThemeToggler />
      </div>
      <Suspense>
        <UserMenu />
      </Suspense>
    </>
  )
}

function GuestActions() {
  return (
    <>
      <AnimatedThemeToggler />
      <AppInfoTrigger
        trigger={
          <button
            type="button"
            aria-label={`About ${APP_NAME}`}
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon" }),
              "bg-background text-muted-foreground hover:bg-muted hover:text-muted-foreground size-8 rounded-full"
            )}
          >
            <Info aria-hidden />
          </button>
        }
      />
      <DialogAuth
        trigger={
          <button
            type="button"
            className={cn(
              buttonVariants({ variant: "ghost" }),
              "text-muted-foreground hover:text-foreground ml-2 font-normal hover:bg-transparent"
            )}
          >
            Sign in
          </button>
        }
      />
    </>
  )
}

function isNewChatShortcut(event: KeyboardEvent): boolean {
  return event.metaKey && event.shiftKey && event.key.toLowerCase() === "u"
}

function NewChatLink() {
  const pathname = usePathname()
  const { push } = useRouter()
  useKeyShortcut(isNewChatShortcut, () => push("/"))

  if (pathname === "/") return null

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            href="/"
            prefetch
            aria-label="New Chat"
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon" }),
              "bg-background text-muted-foreground hover:bg-muted hover:text-foreground rounded-full"
            )}
          >
            <NotePencil aria-hidden className="size-6" />
          </Link>
        }
      />
      <TooltipContent>New Chat ⌘⇧U</TooltipContent>
    </Tooltip>
  )
}
