import { ChatContainer } from "@/app/components/chat/chat-container"
import { LayoutApp } from "@/app/components/layout/layout-app"
import { APP_NAME } from "@/lib/config"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: { absolute: `${APP_NAME}: open source AI chat` },
}

export const dynamic = "force-dynamic"

export default function Home() {
  return (
    <LayoutApp>
      <ChatContainer initialMessages={[]} />
    </LayoutApp>
  )
}
