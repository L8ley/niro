"use client"

import { ChatInput } from "@/app/components/chat-input/chat-input"
import { Conversation } from "@/app/components/chat/conversation"
import { useChatSession } from "@/app/components/chat/use-chat-session"
import { useIntroFade } from "@/app/components/chat/use-intro-fade"
import { ProjectChatItem } from "@/app/components/layout/sidebar/project-chat-item"
import { useChats } from "@/lib/chat-store/chats/provider"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"
import type { Tables } from "@niro/shared/database.types"
import { ChatCircleIcon } from "@phosphor-icons/react"
import { useQuery } from "@tanstack/react-query"
import type { UIMessage } from "ai"
import { AnimatePresence, m } from "motion/react"
import { ProjectContextDialog } from "./project-context-dialog"

const EMPTY_MESSAGES: UIMessage[] = []

type Project = Tables<"projects">

type ProjectViewProps = {
  projectId: string
  initialProject: Project
}

export function ProjectView({ projectId, initialProject }: ProjectViewProps) {
  const { history: allChats } = useChats()
  const chats = allChats.filter((chat) => chat.project_id === projectId)
  const { data: project } = useQuery({
    queryKey: ["project", projectId],
    queryFn: async () => {
      const { data, error } = await createClient()
        .from("projects")
        .select("*")
        .eq("id", projectId)
        .single()

      if (error) throw error
      return data
    },
    initialData: initialProject,
    staleTime: Infinity,
  })
  const { conversation, composer, lifecycle } = useChatSession({
    initialMessages: EMPTY_MESSAGES,
    projectId,
  })
  const introFade = useIntroFade()
  const showOnboarding = !lifecycle.chatId

  return (
    <div
      className={cn(
        "relative flex h-full flex-col items-center",
        showOnboarding
          ? "overflow-x-hidden overflow-y-auto pt-20 md:pt-28"
          : "overflow-clip"
      )}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {showOnboarding && (
          <m.div
            {...introFade}
            className="mt-auto flex w-full max-w-3xl shrink-0 flex-col items-center gap-3 px-4 pb-6"
          >
            <div className="flex max-w-full items-center gap-2">
              <ChatCircleIcon
                aria-hidden
                className="text-muted-foreground size-6 shrink-0"
              />
              <h1 className="min-w-0 text-center text-2xl font-medium tracking-tight wrap-anywhere sm:text-3xl">
                {project.name}
              </h1>
            </div>
            <ProjectContextDialog project={project} />
          </m.div>
        )}
      </AnimatePresence>
      {!showOnboarding && <Conversation {...conversation} />}

      <ChatInput
        {...composer}
        isStarting={showOnboarding}
        className="z-40 pb-3 sm:pb-4"
      />

      <AnimatePresence initial={false} mode="popLayout">
        {showOnboarding && (
          <m.section
            {...introFade}
            className="mb-auto w-full max-w-3xl shrink-0 px-4 pt-6 pb-20"
          >
            <h2 className="text-muted-foreground mb-3 text-sm font-medium">
              {chats.length > 0 ? "Recent chats" : "No chats yet"}
            </h2>
            <div className="flex flex-col gap-2">
              {chats.map((chat) => (
                <ProjectChatItem key={chat.id} chat={chat} />
              ))}
            </div>
          </m.section>
        )}
      </AnimatePresence>
    </div>
  )
}
