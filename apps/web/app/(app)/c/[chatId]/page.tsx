import { ChatContainer } from "@/app/components/chat/chat-container"
import { LayoutApp } from "@/app/components/layout/layout-app"
import { loadChatMessages } from "@/lib/chat-store/messages/load"
import { createClient } from "@/lib/supabase/server"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Chat",
}

export default async function Page({
  params,
}: {
  params: Promise<{ chatId: string }>
}) {
  const [{ chatId }, supabase] = await Promise.all([params, createClient()])
  const initialMessages = await loadChatMessages(supabase, chatId)

  return (
    <LayoutApp>
      <ChatContainer initialMessages={initialMessages} />
    </LayoutApp>
  )
}
