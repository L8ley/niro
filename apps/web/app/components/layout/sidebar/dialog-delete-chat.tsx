import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { useActiveChat } from "@/lib/chat-store/active-chat/provider"
import { useChats } from "@/lib/chat-store/chats/provider"
import { AlertDialog } from "@ui-sdk/react/alert-dialog"
import { useRouter } from "next/navigation"

type DialogDeleteChatProps = {
  chatId: string
  title: string
  isOpen: boolean
  setIsOpen: (isOpen: boolean) => void
}

export function DialogDeleteChat({
  chatId,
  title,
  isOpen,
  setIsOpen,
}: DialogDeleteChatProps): React.JSX.Element {
  return (
    <AlertDialog open={isOpen} onOpenChange={setIsOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete chat?</AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">
            This will permanently delete &quot;{title}&quot; and its messages.
            This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <DeleteChatButton chatId={chatId} />
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

// Reads the chat store here so that rows don't render on every store change.
function DeleteChatButton({ chatId }: { chatId: string }) {
  const { deleteChat } = useChats()
  const { chatId: activeChatId } = useActiveChat()
  const { push } = useRouter()

  return (
    <AlertDialogAction
      data-agent-confirm="Permanently deletes this chat and its messages"
      action={() => {
        deleteChat(chatId, activeChatId ?? undefined, () => push("/")).catch(
          () => {
            // The chat store has already told the person.
          }
        )
      }}
    >
      Delete
    </AlertDialogAction>
  )
}
