import { ChatTitle } from "@/app/components/chat/chat-title"
import type { Chat } from "@/lib/chat-store/types"
import { memo } from "react"
import { ChatTitleEditor } from "./chat-title-editor"
import { DialogDeleteChat } from "./dialog-delete-chat"
import { ItemWithActions } from "./item-with-actions"
import { RowLink } from "./row-link"

type SidebarItemProps = {
  chat: Chat
  currentChatId: string
}

export function SidebarItem({
  chat,
  currentChatId,
}: SidebarItemProps): React.JSX.Element {
  return <ChatRow chat={chat} isCurrent={chat.id === currentChatId} />
}

// With hundreds of chats, rendering every row on each change slows navigation.
const ChatRow = memo(function ChatRow({
  chat,
  isCurrent,
}: {
  chat: Chat
  isCurrent: boolean
}) {
  const title = chat.title || "Untitled chat"

  return (
    <ItemWithActions
      name={title}
      layout="row"
      isCurrent={isCurrent}
      renderEditor={(onClose) => (
        <ChatTitleEditor chat={chat} layout="row" onClose={onClose} />
      )}
      renderDeleteDialog={(dialog) => (
        <DialogDeleteChat chatId={chat.id} title={title} {...dialog} />
      )}
    >
      <RowLink href={`/c/${chat.id}`} name={title} isCurrent={isCurrent}>
        <ChatTitle title={title} />
      </RowLink>
    </ItemWithActions>
  )
})
