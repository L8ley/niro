"use client"

import { ChatTitle } from "@/app/components/chat/chat-title"
import { ProjectList } from "@/app/components/layout/sidebar/sidebar-project"
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { TooltipContent } from "@/components/ui/tooltip"
import { useActiveChat } from "@/lib/chat-store/active-chat/provider"
import type { Chat } from "@/lib/chat-store/types"
import type { useProjects } from "@/lib/projects/use-projects"
import {
  ChatCircle,
  ClockCounterClockwise,
  DotsThree,
  MagnifyingGlass,
  PencilSimple,
  TrashSimple,
  X,
} from "@phosphor-icons/react"
import { createController } from "@ui-sdk/core"
import { AlertDialog } from "@ui-sdk/react/alert-dialog"
import { Dialog, DialogClose, DialogTrigger } from "@ui-sdk/react/dialog"
import { InputClear, InputGroup } from "@ui-sdk/react/input"
import { Menu, MenuTrigger } from "@ui-sdk/react/menu"
import { Tooltip, TooltipTrigger } from "@ui-sdk/react/tooltip"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useRef, useState, type ComponentProps } from "react"
import { z } from "zod"
import {
  HistoryChatLink,
  HistoryNavigation,
  type HistoryNavigationController,
} from "./history-navigation"
import { formatDate } from "./utils"

type HistoryDialogProps = {
  projects?: Pick<ReturnType<typeof useProjects>, "data" | "isError">
  chatHistory: Chat[]
  isLoading?: boolean
  onSaveEdit: (id: string, title: string) => Promise<void>
  onConfirmDelete: (id: string) => Promise<void>
  trigger: NonNullable<ComponentProps<typeof DialogTrigger>["render"]>
  isOpen: boolean
  setIsOpen: (open: boolean) => void
  hasPopover?: boolean
}

type ChatAction = { type: "rename" | "delete"; chat: Chat }
const chatTitleSchema = z.string().trim().min(1)

function RenameChat({
  chat,
  onSave,
  onClose,
  finalFocus,
}: {
  chat: Chat
  onSave: HistoryDialogProps["onSaveEdit"]
  onClose: () => void
  finalFocus: () => HTMLInputElement | null
}) {
  const [isOpen, setIsOpen] = useState(true)
  const [title, setTitle] = useState(chat.title || "")
  const [saveState, setSaveState] = useState<
    { status: "idle" | "saving" } | { status: "error"; message: string }
  >({ status: "idle" })
  const isSaving = saveState.status === "saving"
  const parsedTitle = chatTitleSchema.safeParse(title)

  return (
    <Dialog
      open={isOpen}
      onOpenChange={setIsOpen}
      onOpenChangeComplete={(open) => !open && onClose()}
      dismissible={!isSaving}
    >
      <DialogContent
        showCloseButton={false}
        finalFocus={finalFocus}
        className="gap-5 sm:max-w-sm"
      >
        <DialogTitle>Rename chat</DialogTitle>
        <form
          className="space-y-5"
          onSubmit={async (event) => {
            event.preventDefault()
            if (!parsedTitle.success || isSaving) return
            setSaveState({ status: "saving" })
            try {
              await onSave(chat.id, parsedTitle.data)
              setIsOpen(false)
            } catch {
              setSaveState({
                status: "error",
                message: "Couldn't rename this chat. Try again.",
              })
            }
          }}
        >
          <Input
            aria-label="Chat title"
            value={title}
            onValueChange={setTitle}
            disabled={isSaving}
            autoFocus
            onFocus={(event) => event.currentTarget.select()}
          />
          {saveState.status === "error" && (
            <p role="alert" className="text-destructive text-sm">
              {saveState.message}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <DialogClose
              className={buttonVariants({ variant: "ghost" })}
              disabled={isSaving}
            >
              Cancel
            </DialogClose>
            <Button
              type="submit"
              disabled={!parsedTitle.success || isSaving}
              aria-busy={isSaving}
            >
              {isSaving ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function HistorySearch({
  projects,
  chatHistory,
  isLoading,
  onSaveEdit,
  onConfirmDelete,
  onClose,
}: Pick<
  HistoryDialogProps,
  "projects" | "chatHistory" | "isLoading" | "onSaveEdit" | "onConfirmDelete"
> & {
  onClose: () => void
}) {
  const { chatId } = useActiveChat()
  const { push } = useRouter()
  const chats = chatHistory.toSorted(
    (a, b) =>
      new Date(b.updated_at || b.created_at || 0).getTime() -
      new Date(a.updated_at || a.created_at || 0).getTime()
  )
  const [query, setQuery] = useState("")
  const [action, setAction] = useState<ChatAction | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const [navigation] = useState(() =>
    createController<HistoryNavigationController>()
  )
  const searchQuery = query.trim().toLowerCase()
  const projectNames = new Map(
    projects?.data?.map((project) => [project.id, project.name])
  )
  const filteredChats = chats.filter(
    (chat) =>
      (chat.title || "Untitled chat").toLowerCase().includes(searchQuery) ||
      (chat.project_id &&
        projectNames.get(chat.project_id)?.toLowerCase().includes(searchQuery))
  )
  const focusSearch = () => searchRef.current

  return (
    <>
      <div className="flex items-center justify-between px-5 pt-5 pb-3">
        <DialogTitle className="text-base font-medium">History</DialogTitle>
        <DialogClose
          className={buttonVariants({
            variant: "ghost",
            size: "sm",
            className: "text-muted-foreground h-10 px-3 text-xs sm:h-8",
          })}
        >
          Close
        </DialogClose>
      </div>
      <DialogDescription className="sr-only">
        Find a conversation by title or project. Use the Up and Down arrow keys
        to browse, then Enter to open a chat.
      </DialogDescription>
      <form
        role="search"
        aria-label="History"
        onSubmit={(event) => {
          event.preventDefault()
          const firstChat = filteredChats[0]
          if (isLoading || !firstChat) return
          onClose()
          if (firstChat.id !== chatId) push(`/c/${firstChat.id}`)
        }}
      >
        <InputGroup
          aria-label="Conversation filter"
          className="focus-within:border-ring focus-within:ring-ring/20 relative mx-4 mb-4 rounded-xl border transition-shadow focus-within:ring-2 motion-reduce:transition-none"
        >
          <MagnifyingGlass
            aria-hidden
            className="text-muted-foreground pointer-events-none absolute top-3 left-3 size-5"
          />
          <Input
            ref={searchRef}
            aria-label="Search history"
            placeholder="Search chats by title or project…"
            value={query}
            onValueChange={setQuery}
            className="h-11 rounded-xl border-0 bg-transparent pr-11 pl-10 text-base shadow-none focus-visible:ring-0 md:text-sm dark:bg-transparent"
            autoComplete="off"
            onKeyDown={(event) => {
              if (
                isLoading ||
                filteredChats.length === 0 ||
                event.nativeEvent.isComposing ||
                event.altKey ||
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey
              )
                return
              if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
              event.preventDefault()
              navigation.focusEdge(event.key === "ArrowDown" ? "first" : "last")
            }}
          />
          <InputClear
            aria-label="Clear history search"
            className={buttonVariants({
              variant: "ghost",
              size: "icon",
              className:
                "text-muted-foreground absolute top-0.5 right-0.5 size-10 rounded-lg",
            })}
          >
            <X aria-hidden />
          </InputClear>
        </InputGroup>
      </form>
      <ScrollArea
        aria-label="Conversation scroll area"
        className="mx-2 mb-2 h-[min(30rem,55dvh)] min-h-0"
      >
        {projects && !searchQuery && (
          <section className="px-1">
            <h3 className="text-muted-foreground mb-1 px-2 text-xs font-medium">
              Projects
            </h3>
            <ProjectList
              projects={projects.data}
              isError={projects.isError}
              onNavigate={onClose}
            />
          </section>
        )}
        <div className="flex items-center justify-between px-3 pb-2">
          <h3 className="text-muted-foreground text-xs font-medium">
            {searchQuery ? "Search results" : "Recent chats"}
          </h3>
          <p
            role="status"
            className="text-muted-foreground text-xs tabular-nums"
          >
            {isLoading
              ? "Loading conversations"
              : `${filteredChats.length} ${filteredChats.length === 1 ? "conversation" : "conversations"}`}
          </p>
        </div>
        <HistoryNavigation
          controller={navigation}
          searchInput={focusSearch}
          aria-label="Conversations"
          className="space-y-0.5 pr-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          {isLoading ? (
            <li className="space-y-2 px-4 py-3">
              {[0, 1, 2, 3].map((index) => (
                <Skeleton
                  key={index}
                  aria-hidden
                  className="h-14 rounded-lg motion-reduce:animate-none"
                />
              ))}
            </li>
          ) : filteredChats.length === 0 ? (
            <li className="flex min-h-44 flex-col items-center justify-center px-6 text-center">
              <ClockCounterClockwise
                aria-hidden
                className="text-muted-foreground mx-auto mb-3 size-7"
              />
              <p className="font-medium">
                {searchQuery ? "No chats found" : "No conversations yet"}
              </p>
              <p className="text-muted-foreground mt-1 text-sm">
                {searchQuery
                  ? "Try a different title or fewer words."
                  : "Your conversations will appear here once you start chatting."}
              </p>
            </li>
          ) : (
            <>
              {filteredChats.map((chat) => (
                <li
                  key={chat.id}
                  className="group hover:bg-accent/70 focus-within:bg-accent/70 flex items-center rounded-xl transition-colors duration-(--motion-quick) motion-reduce:transition-none"
                >
                  <HistoryChatLink
                    value={chat.id}
                    render={<Link href={`/c/${chat.id}`} />}
                    aria-label={chat.title || "Untitled chat"}
                    aria-description={
                      chat.project_id
                        ? projectNames.get(chat.project_id)
                        : undefined
                    }
                    aria-current={chat.id === chatId ? "page" : undefined}
                    className="focus-visible:ring-ring flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-3 outline-none focus-visible:ring-2 focus-visible:ring-inset"
                    onClick={(event) => {
                      if (
                        event.metaKey ||
                        event.ctrlKey ||
                        event.shiftKey ||
                        event.altKey
                      )
                        return
                      if (chat.id === chatId) event.preventDefault()
                      onClose()
                    }}
                  >
                    <ChatCircle
                      aria-hidden
                      className="text-muted-foreground size-5 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        <ChatTitle title={chat.title || "Untitled chat"} />
                      </span>
                      {chat.project_id && (
                        <span className="text-muted-foreground block truncate text-xs">
                          {projectNames.get(chat.project_id)}
                        </span>
                      )}
                      <div
                        aria-hidden
                        className="text-muted-foreground mt-1 flex items-center gap-2 text-xs"
                      >
                        <time
                          className="shrink-0"
                          dateTime={
                            chat.updated_at || chat.created_at || undefined
                          }
                        >
                          {formatDate(chat.updated_at || chat.created_at)}
                        </time>
                        {chat.id === chatId && <span>· Current chat</span>}
                      </div>
                    </div>
                  </HistoryChatLink>
                  <Menu
                    onAction={(value) => {
                      if (value === "rename" || value === "delete")
                        setAction({ type: value, chat })
                    }}
                  >
                    <MenuTrigger
                      aria-label={`Actions for ${chat.title || "Untitled chat"}`}
                      className={buttonVariants({
                        variant: "ghost",
                        size: "icon",
                        className:
                          "text-muted-foreground mr-2 size-10 rounded-lg opacity-100 data-open:opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100 [@media(hover:none)]:opacity-100",
                      })}
                    >
                      <DotsThree aria-hidden className="size-5" weight="bold" />
                    </MenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      className="min-w-40 rounded-xl p-1.5"
                    >
                      <DropdownMenuItem
                        value="rename"
                        className="min-h-10 rounded-lg"
                      >
                        <PencilSimple aria-hidden />
                        Rename chat
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        value="delete"
                        data-destructive
                        className="min-h-10 rounded-lg"
                      >
                        <TrashSimple aria-hidden />
                        Delete chat
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </Menu>
                </li>
              ))}
            </>
          )}
        </HistoryNavigation>
      </ScrollArea>
      {action?.type === "rename" && (
        <RenameChat
          chat={action.chat}
          onSave={onSaveEdit}
          onClose={() => setAction(null)}
          finalFocus={focusSearch}
        />
      )}
      <AlertDialog
        open={action?.type === "delete"}
        onOpenChange={(open) => !open && setAction(null)}
        pendingAnnouncement="Deleting conversation"
      >
        <AlertDialogContent finalFocus={focusSearch} className="sm:max-w-sm">
          <AlertDialogTitle>Delete chat?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently delete &quot;
            {action?.chat.title || "Untitled chat"}&quot; and its messages. This
            can&apos;t be undone.
          </AlertDialogDescription>
          <AlertDialogAction
            data-agent-confirm="Permanently deletes this chat and its messages"
            action={() => action && onConfirmDelete(action.chat.id)}
            render={(props, state) => (
              <div className="space-y-4">
                {Boolean(state.error) && (
                  <p role="alert" className="text-destructive text-sm">
                    Couldn&apos;t delete this chat. Try again.
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <AlertDialogCancel disabled={state.pending}>
                    Cancel
                  </AlertDialogCancel>
                  <button {...props}>
                    {state.pending ? "Deleting…" : "Delete forever"}
                  </button>
                </div>
              </div>
            )}
          />
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export function HistoryDialog({
  trigger,
  isOpen,
  setIsOpen,
  hasPopover = true,
  ...props
}: HistoryDialogProps): React.JSX.Element {
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen} presentation="auto">
      {hasPopover ? (
        <Tooltip aria-label="History shortcut">
          <TooltipTrigger
            render={<DialogTrigger shortcut="mod+k" render={trigger} />}
          />
          <TooltipContent>Search history</TooltipContent>
        </Tooltip>
      ) : (
        <DialogTrigger shortcut="mod+k" render={trigger} />
      )}
      <DialogContent
        showCloseButton={false}
        initialFocus='input[aria-label="Search history"]'
        className="flex max-h-[85dvh] flex-col gap-0 overflow-hidden p-0 shadow-xl sm:max-w-xl"
      >
        <HistorySearch {...props} onClose={() => setIsOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}
