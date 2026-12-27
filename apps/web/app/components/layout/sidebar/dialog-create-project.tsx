import { Button, buttonVariants } from "@/components/ui/button"
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { createClient } from "@/lib/supabase/client"
import { useUser } from "@/lib/user-store/provider"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Dialog, DialogClose } from "@ui-sdk/react/dialog"
import { useRouter } from "next/navigation"
import { useState } from "react"

type DialogCreateProjectProps = {
  isOpen: boolean
  setIsOpen: (isOpen: boolean) => void
  onCreated?: () => void
}

export function DialogCreateProject({
  isOpen,
  setIsOpen,
  onCreated,
}: DialogCreateProjectProps): React.JSX.Element {
  const [draft, setDraft] = useState("")
  const name = draft.trim()
  const { user } = useUser()
  const { push } = useRouter()
  const queryClient = useQueryClient()
  const { mutate, isPending, isError, reset } = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Unauthorized")
      const { data, error } = await createClient()
        .from("projects")
        .insert({ name, user_id: user.id })
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: (project) => {
      void queryClient.invalidateQueries({
        queryKey: ["projects", project.user_id],
      })
    },
  })

  function close() {
    setIsOpen(false)
    setDraft("")
    // Also lets go of a running save, so it can't open the project later.
    reset()
  }

  function createProject(event: React.FormEvent) {
    event.preventDefault()
    if (!name || isPending) return
    mutate(undefined, {
      onSuccess: (project) => {
        push(`/p/${project.id}`)
        close()
        onCreated?.()
      },
    })
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => (open ? setIsOpen(true) : close())}
    >
      <DialogContent>
        <form onSubmit={createProject}>
          <DialogHeader>
            <DialogTitle>Create New Project</DialogTitle>
            <DialogDescription>Give your project a name.</DialogDescription>
          </DialogHeader>
          <Input
            aria-label="Project name"
            placeholder="Project name"
            value={draft}
            onValueChange={setDraft}
            className="my-4"
          />
          {isError && (
            <p role="alert" className="text-destructive mb-4 text-sm">
              Couldn&apos;t create your project. Try again.
            </p>
          )}
          <DialogFooter>
            <DialogClose className={buttonVariants({ variant: "outline" })}>
              Cancel
            </DialogClose>
            <Button
              type="submit"
              disabled={!name || isPending}
              focusableWhenDisabled
            >
              {isPending ? "Creating…" : "Create Project"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
