"use client"

import { HistoryTrigger } from "@/app/components/history/history-trigger"
import { groupChatsByDate } from "@/app/components/history/utils"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  useSidebar,
} from "@/components/ui/sidebar"
import { useChats } from "@/lib/chat-store/chats/provider"
import { PRIVACY_URL, TERMS_URL } from "@/lib/config"
import { cn } from "@/lib/utils"
import {
  ChatTeardropTextIcon,
  MagnifyingGlassIcon,
  NotePencilIcon,
  XIcon,
} from "@phosphor-icons/react"
import { DialogShortcut } from "@ui-sdk/react/dialog"
import { useParams, usePathname, useRouter } from "next/navigation"
import { useEffect } from "react"
import { sidebarRowStyle } from "./row-style"
import { SidebarList } from "./sidebar-list"
import { SidebarProject } from "./sidebar-project"

const SHORTCUT_STYLE =
  "text-muted-foreground ml-auto font-sans text-xs opacity-0 transition-opacity duration-150 group-hover/shortcut:opacity-100"

export function AppSidebar(): React.JSX.Element {
  const { isMobile, setOpenMobile } = useSidebar()
  const { push } = useRouter()
  const pathname = usePathname()

  useEffect(() => setOpenMobile(false), [pathname, setOpenMobile])

  return (
    <Sidebar className="border-border/40">
      <SidebarHeader className="h-app-header border-border/40 justify-center border-b px-3 py-0">
        {isMobile && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close sidebar"
            onClick={() => setOpenMobile(false)}
            className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            <XIcon aria-hidden className="size-6" />
          </Button>
        )}
      </SidebarHeader>
      <SidebarContent
        className="overflow-hidden"
        onClick={(event) => {
          // Closes at once, even for the page that is already open.
          const isLink =
            event.target instanceof Element && event.target.closest("a")
          if (isLink && event.defaultPrevented) setOpenMobile(false)
        }}
      >
        <ScrollArea className="min-h-0 flex-1">
          <div className="px-3 pt-3">
            <div className="mb-5">
              <button
                type="button"
                className={cn(
                  sidebarRowStyle,
                  "group/shortcut flex items-center gap-2 px-2"
                )}
                onClick={() => {
                  setOpenMobile(false)
                  push("/")
                }}
              >
                <NotePencilIcon aria-hidden className="size-5" />
                New Chat
                <span aria-hidden className={SHORTCUT_STYLE}>
                  ⌘⇧U
                </span>
              </button>
              <HistoryTrigger
                hasPopover={false}
                classNameTrigger={cn(
                  sidebarRowStyle,
                  "group/shortcut justify-start bg-transparent px-2 font-normal"
                )}
                icon={<MagnifyingGlassIcon aria-hidden className="size-5" />}
                label={
                  <>
                    Search
                    <DialogShortcut
                      className={cn(
                        SHORTCUT_STYLE,
                        "group-focus-visible/shortcut:opacity-100"
                      )}
                    />
                  </>
                }
              />
            </div>
            <SidebarProject />
            <DatedChats />
          </div>
        </ScrollArea>
      </SidebarContent>
      <SidebarFooter className="border-border/40 flex-row justify-center gap-3 border-t px-3">
        <PolicyLink href={TERMS_URL}>Terms</PolicyLink>
        <PolicyLink href={PRIVACY_URL}>Privacy</PolicyLink>
      </SidebarFooter>
    </Sidebar>
  )
}

function DatedChats() {
  const { chatId } = useParams<{ chatId: string }>()
  const { history, isLoading } = useChats()

  if (isLoading) return null

  if (history.length === 0) {
    return (
      <div className="text-muted-foreground flex h-[calc(100dvh-160px)] flex-col items-center justify-center gap-1 text-center">
        <ChatTeardropTextIcon aria-hidden className="size-6 opacity-40" />
        <p className="font-medium">No chats yet</p>
        <p className="text-sm opacity-70">
          Start one and it will show up here.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      {groupChatsByDate(history).map(({ name, chats }) => (
        <SidebarList
          key={name}
          title={name}
          items={chats}
          currentChatId={chatId}
        />
      ))}
    </div>
  )
}

function PolicyLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-muted-foreground hover:text-foreground text-xs hover:underline"
    >
      {children}
    </a>
  )
}
