"use client"

import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { APP_NAME } from "@/lib/config"
import { fetchClient } from "@/lib/fetch"
import { toast } from "@/lib/toast"
import { CircleNotch, Lightbulb, Trash } from "@phosphor-icons/react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertDialog } from "@ui-sdk/react/alert-dialog"
import { Button as ButtonPrimitive } from "@ui-sdk/react/button"
import { Dialog } from "@ui-sdk/react/dialog"
import { AnimatePresence, m } from "motion/react"
import { useState } from "react"

type Memory = {
  id: string
  memory: string
  createdAt: string
}

type DialogManageMemoriesProps = {
  isOpen: boolean
  setIsOpen: (isOpen: boolean) => void
}

const DAY_MS = 24 * 60 * 60 * 1000

function formatRelativeDate(date: string) {
  const savedAt = new Date(date)
  const ageInDays = Math.floor((Date.now() - savedAt.getTime()) / DAY_MS)

  if (ageInDays < 1) return "Today"
  if (ageInDays === 1) return "Yesterday"
  if (ageInDays < 7) return `${ageInDays}d ago`
  if (ageInDays < 30) return `${Math.floor(ageInDays / 7)}w ago`
  return savedAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })
}

export function DialogManageMemories({
  isOpen,
  setIsOpen,
}: DialogManageMemoriesProps) {
  const queryClient = useQueryClient()
  const [deleteAllOpen, setDeleteAllOpen] = useState(false)
  // The list empties before the confirmation has finished closing.
  const [deleteAllCount, setDeleteAllCount] = useState(0)

  const { data: memories = [], isLoading } = useQuery<Memory[]>({
    queryKey: ["memories"],
    queryFn: async () => {
      const res = await fetchClient("/api/memories")
      if (!res.ok) throw new Error("Failed to fetch memories")
      return res.json()
    },
    enabled: isOpen,
  })

  const deleteMutation = useMutation({
    mutationFn: async (memoryId: string) => {
      const res = await fetchClient("/api/memories", {
        method: "DELETE",
        body: JSON.stringify({ memoryId }),
      })
      if (!res.ok) throw new Error("Failed to delete memory")
    },
    onMutate: async (memoryId) => {
      await queryClient.cancelQueries({ queryKey: ["memories"] })
      const previous = queryClient.getQueryData<Memory[]>(["memories"])
      queryClient.setQueryData<Memory[]>(["memories"], (old) =>
        old?.filter((m) => m.id !== memoryId)
      )
      return { previous }
    },
    onError: (_err, _id, context) => {
      queryClient.setQueryData(["memories"], context?.previous)
      toast({ title: "Failed to delete memory" })
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["memories"] })
    },
  })

  const deleteAllMutation = useMutation({
    mutationFn: async () => {
      const res = await fetchClient("/api/memories", {
        method: "DELETE",
        body: JSON.stringify({ all: true }),
      })
      if (!res.ok) throw new Error("Failed to delete all memories")
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ["memories"] })
      const previous = queryClient.getQueryData<Memory[]>(["memories"])
      queryClient.setQueryData<Memory[]>(["memories"], [])
      return { previous }
    },
    onSuccess: () => {
      toast({ title: "All memories deleted" })
      setDeleteAllOpen(false)
    },
    onError: (_err, _vars, context) => {
      queryClient.setQueryData(["memories"], context?.previous)
      toast({ title: "Failed to delete memories" })
      setDeleteAllOpen(false)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["memories"] })
    },
  })

  return (
    <>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="flex max-h-[80vh] flex-col gap-0 p-0">
          <DialogHeader className="px-6 pt-6 pb-4">
            <DialogTitle>Memories</DialogTitle>
            <DialogDescription>
              Things {APP_NAME} has learned about you across conversations.
            </DialogDescription>
          </DialogHeader>

          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <CircleNotch className="text-muted-foreground size-5 animate-spin" />
            </div>
          ) : memories.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-12">
              <div className="bg-muted flex size-10 items-center justify-center rounded-full">
                <Lightbulb className="text-muted-foreground size-5" />
              </div>
              <div className="text-center">
                <p className="text-sm font-medium">No memories yet</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  Memories will appear here as you chat with {APP_NAME}.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto border-t">
                <AnimatePresence initial={false}>
                  {memories.map((memory) => (
                    <m.div
                      key={memory.id}
                      layout
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: "easeInOut" }}
                    >
                      <div className="group border-border/50 hover:bg-muted/40 flex items-start gap-3 border-b px-6 py-3 transition-colors">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm leading-relaxed">
                            {memory.memory}
                          </p>
                          {memory.createdAt && (
                            <p className="text-muted-foreground mt-1 text-[11px]">
                              {formatRelativeDate(memory.createdAt)}
                            </p>
                          )}
                        </div>
                        <ButtonPrimitive
                          className="hover:bg-destructive/10 hover:text-destructive text-muted-foreground mt-0.5 shrink-0 rounded-md p-1.5 opacity-0 transition-all group-hover:opacity-100"
                          onClick={() => deleteMutation.mutate(memory.id)}
                          disabled={deleteMutation.isPending}
                        >
                          <Trash className="size-3.5" />
                        </ButtonPrimitive>
                      </div>
                    </m.div>
                  ))}
                </AnimatePresence>
              </div>

              <div className="flex items-center justify-between border-t px-6 py-3">
                <span className="text-muted-foreground text-xs tabular-nums">
                  {memories.length}{" "}
                  {memories.length === 1 ? "memory" : "memories"}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={() => {
                    setDeleteAllCount(memories.length)
                    setDeleteAllOpen(true)
                  }}
                >
                  <Trash className="size-3.5" />
                  Delete all
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteAllOpen} onOpenChange={setDeleteAllOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete all memories?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {deleteAllCount}{" "}
              {deleteAllCount === 1 ? "memory" : "memories"}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteAllMutation.mutate()}>
              Delete all
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
