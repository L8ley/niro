"use client"

import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import {
  MAX_PROJECT_FILES,
  MAX_PROJECT_INSTRUCTIONS_LENGTH,
  MAX_PROJECT_PDF_FILE_SIZE_BYTES,
  MAX_PROJECT_TEXT_FILE_SIZE_BYTES,
  PROJECT_FILE_ACCEPT,
  projectFileSchema,
  type ProjectFile,
} from "@/lib/projects/files"
import { createClient } from "@/lib/supabase/client"
import type { Tables } from "@niro/shared/database.types"
import { EXCEL_FILE_ERROR, isExcelFile } from "@niro/shared/uploads"
import { Plus, SlidersHorizontal, Trash } from "@phosphor-icons/react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertDialog, AlertDialogTrigger } from "@ui-sdk/react/alert-dialog"
import { Dialog, DialogTrigger } from "@ui-sdk/react/dialog"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input"
import { useState } from "react"
import { z } from "zod"

const EMPTY_FILES: File[] = []
const projectFileListSchema = projectFileSchema.array()
const projectFileErrorSchema = z.object({ error: z.string() })

async function requestProjectFiles(url: string, init?: RequestInit) {
  const response = await fetch(url, init)
  if (!response.ok) {
    const error = projectFileErrorSchema.safeParse(
      await response.json().catch(() => null)
    )
    throw new Error(
      error.success
        ? error.data.error
        : "Couldn't access project files. Please try again."
    )
  }
  return response
}

export function ProjectContextDialog({
  project,
}: {
  project: Tables<"projects">
}) {
  return (
    <Dialog presentation="auto">
      <DialogTrigger
        render={
          <Button variant="outline" size="sm">
            <SlidersHorizontal aria-hidden className="size-4" />
            Project context
          </Button>
        }
      />
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Project context</DialogTitle>
          <DialogDescription>
            These instructions and private files are available in every chat in
            this project.
          </DialogDescription>
        </DialogHeader>
        <ProjectInstructions project={project} />
        <ProjectFiles projectId={project.id} />
      </DialogContent>
    </Dialog>
  )
}

function ProjectInstructions({ project }: { project: Tables<"projects"> }) {
  const [instructions, setInstructions] = useState(project.instructions)
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: async (value: string) => {
      const { data, error } = await createClient()
        .from("projects")
        .update({ instructions: value })
        .eq("id", project.id)
        .select("instructions")
        .single()
      if (error) throw error
      return data.instructions
    },
    onSuccess: (value) => {
      setInstructions(value)
      queryClient.setQueryData<Tables<"projects">>(
        ["project", project.id],
        (current) => ({ ...(current ?? project), instructions: value })
      )
    },
  })

  return (
    <form
      className="grid min-w-0 gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const trimmed = instructions.trim()
        if (!save.isPending && trimmed !== project.instructions) {
          save.mutate(trimmed)
        }
      }}
    >
      <Field name="instructions" className="grid gap-2">
        <FieldLabel className="text-sm font-medium">Instructions</FieldLabel>
        <Textarea
          className="min-h-28"
          placeholder="For example, use plain language and cite the project files you use."
          value={instructions}
          onValueChange={(value) => {
            setInstructions(value)
            save.reset()
          }}
          maxLength={MAX_PROJECT_INSTRUCTIONS_LENGTH}
          disabled={save.isPending}
        />
      </Field>
      {save.isError && (
        <p role="alert" className="text-destructive text-sm">
          Couldn&apos;t save instructions. Please try again.
        </p>
      )}
      <div className="flex items-center justify-end gap-3">
        <span role="status" className="text-muted-foreground text-sm">
          {save.isSuccess ? "Saved" : null}
        </span>
        <Button
          type="submit"
          size="sm"
          disabled={
            save.isPending || instructions.trim() === project.instructions
          }
        >
          {save.isPending ? "Saving…" : "Save instructions"}
        </Button>
      </div>
    </form>
  )
}

function ProjectFiles({ projectId }: { projectId: string }) {
  const url = "/api/projects/" + projectId + "/files"
  const queryClient = useQueryClient()
  const queryKey = ["project-files", projectId]
  const files = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const response = await requestProjectFiles(url, { signal })
      return projectFileListSchema.parse(await response.json())
    },
  })
  const [rejection, setRejection] = useState<string | null>(null)
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const body = new FormData()
      body.append("file", file)
      await requestProjectFiles(url, { method: "POST", body })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  })
  const hasReachedLimit = (files.data?.length ?? 0) >= MAX_PROJECT_FILES

  return (
    <section
      aria-labelledby="project-files-heading"
      className="grid min-w-0 gap-3 border-t pt-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h3 id="project-files-heading" className="text-sm font-medium">
          Private files
        </h3>
        <FileInput
          aria-label="Project file"
          accept={PROJECT_FILE_ACCEPT}
          maxSize={MAX_PROJECT_PDF_FILE_SIZE_BYTES}
          value={EMPTY_FILES}
          disabled={upload.isPending || hasReachedLimit}
          onValueChange={(_, { added: [file] }) => {
            if (!file) return
            setRejection(null)
            upload.mutate(file)
          }}
          onReject={(rejected) => {
            upload.reset()
            setRejection(
              rejected.some(({ file }) => isExcelFile(file.name))
                ? EXCEL_FILE_ERROR
                : "Choose a supported file within the size limit."
            )
          }}
        >
          <FileInputTrigger
            render={
              <Button id="project-add-file" variant="outline" size="sm">
                <Plus className="size-4" aria-hidden />
                {upload.isPending ? "Uploading…" : "Add file"}
              </Button>
            }
          />
        </FileInput>
      </div>
      <p className="text-muted-foreground text-xs">
        {hasReachedLimit ? (
          "Remove a file to add another."
        ) : (
          <>
            Up to {MAX_PROJECT_FILES} files. PDF up to{" "}
            {MAX_PROJECT_PDF_FILE_SIZE_BYTES / (1024 * 1024)} MiB. TXT,
            Markdown, CSV, and JSON up to{" "}
            {MAX_PROJECT_TEXT_FILE_SIZE_BYTES / 1024} KiB.
          </>
        )}
      </p>
      {(rejection || upload.error) && (
        <p role="alert" className="text-destructive text-sm">
          {rejection ?? upload.error?.message}
        </p>
      )}
      {files.isPending && (
        <p role="status" className="text-muted-foreground text-sm">
          Loading files…
        </p>
      )}
      {files.isError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 text-sm"
        >
          Couldn&apos;t load project files.
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void files.refetch()}
          >
            Retry
          </Button>
        </div>
      )}
      {files.data?.length === 0 && (
        <p className="text-muted-foreground text-sm">No files yet.</p>
      )}
      {files.data && files.data.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {files.data.map((file) => (
            <ProjectFileRow
              key={file.id}
              file={file}
              url={url + "/" + file.id}
              onRemoved={() => queryClient.invalidateQueries({ queryKey })}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

function ProjectFileRow({
  file,
  url,
  onRemoved,
}: {
  file: ProjectFile
  url: string
  onRemoved: () => Promise<void>
}) {
  return (
    <li className="flex items-center justify-between gap-2 px-3 py-1.5">
      <a
        href={url}
        download={file.name}
        title={file.name}
        className="min-w-0 truncate text-sm hover:underline"
      >
        {file.name}
      </a>
      <AlertDialog pendingAnnouncement="Removing project file">
        <AlertDialogTrigger
          render={
            <Button
              size="icon"
              variant="ghost"
              aria-label={"Remove " + file.name}
            >
              <Trash className="size-4" aria-hidden />
            </Button>
          }
        />
        <AlertDialogContent finalFocus="#project-add-file">
          <AlertDialogTitle>Remove file?</AlertDialogTitle>
          <AlertDialogDescription>
            Remove {file.name} from the context available to new replies.
          </AlertDialogDescription>
          <AlertDialogAction
            data-agent-confirm="Removes this file from the project"
            action={async () => {
              await requestProjectFiles(url, { method: "DELETE" })
              await onRemoved()
            }}
            render={(props, state) => (
              <div className="grid gap-3">
                {Boolean(state.error) && (
                  <p role="alert" className="text-destructive text-sm">
                    Couldn&apos;t remove the file. Please try again.
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <AlertDialogCancel disabled={state.pending}>
                    Cancel
                  </AlertDialogCancel>
                  <button {...props}>
                    {state.pending ? "Removing…" : "Remove file"}
                  </button>
                </div>
              </div>
            )}
          />
        </AlertDialogContent>
      </AlertDialog>
    </li>
  )
}
