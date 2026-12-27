import { createClient } from "@/lib/supabase/client"
import { toast } from "@/lib/toast"
import type { Tables } from "@niro/shared/database.types"
import { FolderIcon } from "@phosphor-icons/react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { usePathname } from "next/navigation"
import { DialogDeleteProject } from "./dialog-delete-project"
import { ItemWithActions } from "./item-with-actions"
import { NameEditor } from "./name-editor"
import { RowLink } from "./row-link"

type Project = Tables<"projects">

function useRenameProject({ id, user_id }: Project) {
  const queryClient = useQueryClient()
  const listKey = ["projects", user_id]
  const projectKey = ["project", id]

  return useMutation({
    mutationFn: async (name: string) => {
      const { error } = await createClient()
        .from("projects")
        .update({ name })
        .eq("id", id)
      if (error) throw error
    },
    onMutate: async (name) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: listKey }),
        queryClient.cancelQueries({ queryKey: projectKey }),
      ])
      const list = queryClient.getQueryData<Project[]>(listKey)
      const project = queryClient.getQueryData<Project>(projectKey)
      queryClient.setQueryData(
        listKey,
        list?.map((item) => (item.id === id ? { ...item, name } : item))
      )
      queryClient.setQueryData(projectKey, project && { ...project, name })
      return { list, project }
    },
    onError: (_error, _name, previous) => {
      queryClient.setQueryData(listKey, previous?.list)
      queryClient.setQueryData(projectKey, previous?.project)
      toast({ title: "Failed to rename project", status: "error" })
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: listKey })
      void queryClient.invalidateQueries({ queryKey: projectKey })
    },
  })
}

type ProjectItemProps = {
  project: Project
  onNavigate?: () => void
}

export function ProjectItem({
  project,
  onNavigate,
}: ProjectItemProps): React.JSX.Element {
  const href = `/p/${project.id}`
  const isCurrent = usePathname().startsWith(href)
  const { mutate: renameProject } = useRenameProject(project)

  return (
    <ItemWithActions
      name={project.name}
      layout="row"
      isCurrent={isCurrent}
      renderEditor={(onClose) => (
        <NameEditor
          name={project.name}
          layout="row"
          icon={<FolderIcon aria-hidden className="mr-2 size-5 shrink-0" />}
          fieldLabel="Project name"
          saveLabel="Save project name"
          onSave={renameProject}
          onClose={onClose}
        />
      )}
      renderDeleteDialog={(dialog) => (
        <DialogDeleteProject project={project} {...dialog} />
      )}
    >
      <RowLink
        href={href}
        name={project.name}
        icon={<FolderIcon aria-hidden className="size-5 shrink-0" />}
        isCurrent={isCurrent}
        onNavigate={onNavigate}
      />
    </ItemWithActions>
  )
}
