import { useChats } from "@/lib/chat-store/chats/provider"
import type { Chat } from "@/lib/chat-store/types"
import { toast } from "@/lib/toast"
import { ChatCircleIcon } from "@phosphor-icons/react"
import { NameEditor, type CloseEditor } from "./name-editor"

type ChatTitleEditorProps = {
  chat: Chat
  layout: "row" | "card"
  onClose: CloseEditor
}

export function ChatTitleEditor({
  chat,
  layout,
  onClose,
}: ChatTitleEditorProps): React.JSX.Element {
  const { updateTitle } = useChats()

  async function saveTitle(title: string): Promise<void> {
    try {
      await updateTitle(chat.id, title)
    } catch {
      toast({ title: "Failed to update title", status: "error" })
    }
  }

  return (
    <NameEditor
      name={chat.title || ""}
      layout={layout}
      icon={
        layout === "card" && (
          <ChatCircleIcon
            aria-hidden
            className="text-muted-foreground mr-3 size-4 shrink-0"
          />
        )
      }
      fieldLabel="Chat title"
      saveLabel="Save title"
      onSave={saveTitle}
      onClose={onClose}
    />
  )
}
