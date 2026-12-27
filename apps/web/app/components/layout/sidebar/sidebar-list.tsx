import type { Chat } from "@/lib/chat-store/types"
import { SidebarItem } from "./sidebar-item"

type SidebarListProps = {
  title: string
  items: Chat[]
  currentChatId: string
}

export function SidebarList({
  title,
  items,
  currentChatId,
}: SidebarListProps): React.JSX.Element {
  return (
    <section>
      <h3 className="truncate px-2 pt-3 pb-2 text-xs font-semibold">{title}</h3>
      <div className="flex flex-col gap-0.5">
        {items.map((chat) => (
          <SidebarItem
            key={chat.id}
            chat={chat}
            currentChatId={currentChatId}
          />
        ))}
      </div>
    </section>
  )
}
