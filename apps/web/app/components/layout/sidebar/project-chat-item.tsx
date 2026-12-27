import { ChatTitle } from "@/app/components/chat/chat-title"
import { formatDate } from "@/app/components/history/utils"
import type { Chat } from "@/lib/chat-store/types"
import Link from "next/link"
import { ChatTitleEditor } from "./chat-title-editor"
import { DialogDeleteChat } from "./dialog-delete-chat"
import { ItemWithActions } from "./item-with-actions"

export function ProjectChatItem({ chat }: { chat: Chat }): React.JSX.Element {
  const title = chat.title || "Untitled chat"
  const lastActiveAt = chat.updated_at || chat.created_at

  return (
    <ItemWithActions
      name={title}
      layout="card"
      renderEditor={(onClose) => (
        <ChatTitleEditor chat={chat} layout="card" onClose={onClose} />
      )}
      renderDeleteDialog={(dialog) => (
        <DialogDeleteChat chatId={chat.id} title={title} {...dialog} />
      )}
    >
      <Link href={`/c/${chat.id}`} prefetch className="block rounded-lg p-3">
        <h3 className="truncate pr-9 font-medium">
          <ChatTitle title={title} />
        </h3>
        {lastActiveAt && (
          <p className="text-muted-foreground mt-1 text-sm">
            {formatDate(lastActiveAt)}
          </p>
        )}
      </Link>
    </ItemWithActions>
  )
}
