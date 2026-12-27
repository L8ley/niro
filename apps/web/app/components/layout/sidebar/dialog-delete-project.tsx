import { buttonVariants } from "@/components/ui/button"
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useActiveChat } from "@/lib/chat-store/active-chat/provider"
import { useChats } from "@/lib/chat-store/chats/provider"
import type { Tables } from "@niro/shared/database.types"
import { useQueryClient } from "@tanstack/react-query"
import { Dialog, DialogClose } from "@ui-sdk/react/dialog"
import { usePathname, useRouter } from "next/navigation"

type Project = Tables<"projects">

type DialogDeleteProjectProps = {
  project: Project
  isOpen: boolean
  setIsOpen: (isOpen: boolean) => void
}

export function DialogDeleteProject({
  project,
  isOpen,
  setIsOpen,
}: DialogDeleteProjectProps): React.JSX.Element {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={setIsOpen}
      pendingAnnouncement="Deleting project"
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete Project</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            This will permanently delete &quot;{project.name}&quot; with all its
            chats and files. This can&apos;t be undone.
          </DialogDescription>
        </DialogHeader>
        <DeleteProjectActions project={project} />
      </DialogContent>
    </Dialog>
  )
}

function DeleteProjectActions({ project }: { project: Project }) {
  const queryClient = useQueryClient()
  const { push } = useRouter()
  const pathname = usePathname()
  const { chatId } = useActiveChat()
  const { chats } = useChats()
  const isReadingProject =
    pathname.startsWith(`/p/${project.id}`) ||
    chats.some((chat) => chat.id === chatId && chat.project_id === project.id)

  async function deleteProject() {
    const response = await fetch(`/api/projects/${project.id}`, {
      method: "DELETE",
    })
    if (!response.ok) throw new Error("Failed to delete project")
    void queryClient.invalidateQueries({
      queryKey: ["projects", project.user_id],
    })
    void queryClient.invalidateQueries({ queryKey: ["chats", project.user_id] })
    if (isReadingProject) push("/")
  }

  return (
    <DialogClose
      data-agent-confirm="Permanently deletes this project, its chats and its files"
      action={deleteProject}
      className={buttonVariants({
        variant: "destructive",
        className: "data-pending:opacity-50",
      })}
      render={(props, state) => (
        <div className="grid gap-4">
          {Boolean(state.error) && (
            <p role="alert" className="text-destructive text-sm">
              Couldn&apos;t delete this project. Try again.
            </p>
          )}
          <DialogFooter>
            <DialogClose
              disabled={state.pending}
              className={buttonVariants({
                variant: "outline",
                className: "disabled:opacity-50",
              })}
            >
              Cancel
            </DialogClose>
            <button {...props}>
              {state.pending ? "Deleting…" : "Delete Project"}
            </button>
          </DialogFooter>
        </div>
      )}
    />
  )
}
