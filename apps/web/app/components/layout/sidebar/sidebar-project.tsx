"use client"

import { useProjects } from "@/lib/projects/use-projects"
import { cn } from "@/lib/utils"
import type { Tables } from "@niro/shared/database.types"
import { FolderPlusIcon } from "@phosphor-icons/react"
import { Button as ButtonPrimitive } from "@ui-sdk/react/button"
import { useState } from "react"
import { DialogCreateProject } from "./dialog-create-project"
import { ProjectItem } from "./project-item"
import { sidebarRowStyle } from "./row-style"

type Project = Tables<"projects">

export function SidebarProject() {
  const { data: projects, isError } = useProjects()
  return <ProjectList projects={projects} isError={isError} />
}

export function ProjectList({
  projects,
  isError,
  onNavigate,
}: {
  projects?: Project[]
  isError: boolean
  onNavigate?: () => void
}) {
  const [isDialogOpen, setIsDialogOpen] = useState(false)

  return (
    <div className="mb-5 flex flex-col gap-1">
      <ButtonPrimitive
        className={cn(sidebarRowStyle, "flex items-center gap-2 px-2")}
        onClick={() => setIsDialogOpen(true)}
      >
        <FolderPlusIcon aria-hidden className="size-5" />
        New project
      </ButtonPrimitive>

      {isError && (
        <p role="alert" className="px-2 text-sm">
          Couldn&apos;t load projects.
        </p>
      )}
      {projects?.map((project) => (
        <ProjectItem
          key={project.id}
          project={project}
          onNavigate={onNavigate}
        />
      ))}

      <DialogCreateProject
        isOpen={isDialogOpen}
        setIsOpen={setIsDialogOpen}
        onCreated={onNavigate}
      />
    </div>
  )
}
