"use client"

import { ChatInput } from "@/app/components/chat-input/chat-input"
import { APP_NAME } from "@/lib/config"
import { useUser } from "@/lib/user-store/provider"
import { cn } from "@/lib/utils"
import type { UIMessage } from "ai"
import { AnimatePresence, m } from "motion/react"
import dynamic from "next/dynamic"
import { redirect } from "next/navigation"
import { useState } from "react"
import { Conversation } from "./conversation"
import { useChatSession } from "./use-chat-session"

const DialogAuth = dynamic(
  () => import("./dialog-auth").then((module) => module.DialogAuth),
  { ssr: false }
)
const FeedbackWidget = dynamic(
  () => import("./feedback-widget").then((module) => module.FeedbackWidget),
  { ssr: false }
)

export function ChatContainer({
  initialMessages,
}: {
  initialMessages: UIMessage[]
}): React.JSX.Element {
  const { user } = useUser()
  const [isSignInOpen, setIsSignInOpen] = useState(false)
  const { conversation, composer, lifecycle } = useChatSession({
    initialMessages,
    onAuthRequired: () => setIsSignInOpen(true),
  })
  const { chatId, isEmpty, status } = lifecycle

  const isBusy =
    lifecycle.isSubmitting || status === "submitted" || status === "streaming"
  const isMissingChat =
    chatId &&
    !lifecycle.isChatsLoading &&
    !lifecycle.hasActiveChat &&
    isEmpty &&
    !isBusy &&
    !lifecycle.hasSentFirstMessage
  if (isMissingChat) redirect("/")

  const isStarting = !chatId && isEmpty

  return (
    <div
      className={cn(
        "relative h-full w-full",
        isStarting
          ? "grid grid-cols-1 grid-rows-[1fr_auto_minmax(0,1fr)] justify-items-center gap-y-4 overflow-y-auto py-16"
          : "flex flex-col items-center"
      )}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {isStarting ? (
          <m.h1
            key="greeting"
            className="mb-2 w-full self-end px-4 text-center text-3xl font-medium tracking-tight"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            How can <span className="text-niro-glass">{APP_NAME}</span> help?
          </m.h1>
        ) : (
          <Conversation key="conversation" {...conversation} />
        )}
      </AnimatePresence>
      <div
        className={cn(
          "relative w-full max-w-3xl shrink-0",
          isStarting
            ? "row-span-2 grid grid-cols-1 grid-rows-subgrid items-start"
            : "pb-3 sm:pb-4"
        )}
      >
        <ChatInput {...composer} />
      </div>
      {user ? (
        <FeedbackWidget authUserId={user.id} />
      ) : (
        <DialogAuth open={isSignInOpen} setOpen={setIsSignInOpen} />
      )}
    </div>
  )
}
