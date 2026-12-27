"use client"

import { Button } from "@/components/ui/button"
import { useActiveChat } from "@/lib/chat-store/active-chat/provider"
import { useChats } from "@/lib/chat-store/chats/provider"
import { useProjects } from "@/lib/projects/use-projects"
import { cn } from "@/lib/utils"
import { ListMagnifyingGlass } from "@phosphor-icons/react"
import { useRouter } from "next/navigation"
import { useState, type ReactNode } from "react"
import { HistoryDialog } from "./history-dialog"

type HistoryTriggerProps = {
  classNameTrigger?: string
  icon?: ReactNode
  label?: ReactNode
  hasPopover?: boolean
}

export function HistoryTrigger({
  classNameTrigger,
  icon = <ListMagnifyingGlass aria-hidden />,
  label,
  hasPopover,
}: HistoryTriggerProps): React.JSX.Element {
  const [isOpen, setIsOpen] = useState(false)
  const { push } = useRouter()
  const { chatId } = useActiveChat()
  const { history, isLoading, updateTitle, deleteChat } = useChats()
  const projects = useProjects()

  function leaveDeletedChat() {
    setIsOpen(false)
    push("/")
  }

  return (
    <HistoryDialog
      isOpen={isOpen}
      setIsOpen={setIsOpen}
      hasPopover={hasPopover}
      chatHistory={history}
      isLoading={isLoading}
      projects={projects}
      onSaveEdit={updateTitle}
      onConfirmDelete={(id) =>
        deleteChat(id, chatId ?? undefined, leaveDeletedChat)
      }
      trigger={
        <Button
          variant="ghost"
          size={label ? null : "icon"}
          aria-label="Search history"
          className={cn(
            "bg-background text-muted-foreground hover:bg-muted hover:text-foreground pointer-events-auto rounded-full [&_svg:not([class*='size-'])]:size-5",
            classNameTrigger
          )}
        >
          {icon}
          {label}
        </Button>
      }
    />
  )
}
