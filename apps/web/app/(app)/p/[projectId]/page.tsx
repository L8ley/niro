import { LayoutApp } from "@/app/components/layout/layout-app"
import { createClient } from "@/lib/supabase/server"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ProjectView } from "./project-view"

export const metadata: Metadata = {
  title: "Project",
}

type Props = {
  params: Promise<{ projectId: string }>
}

export default async function Page({ params }: Props) {
  const [{ projectId }, supabase] = await Promise.all([params, createClient()])
  const { data: authData, error: authError } = await supabase.auth.getClaims()
  const userId = authData?.claims.sub
  if (authError || !userId) {
    redirect("/")
  }

  const { data: project } = await supabase
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .eq("user_id", userId)
    .single()
  if (!project) {
    redirect("/")
  }

  return (
    <LayoutApp>
      <ProjectView
        projectId={projectId}
        initialProject={project}
        key={projectId}
      />
    </LayoutApp>
  )
}
