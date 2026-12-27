import { APP_DOMAIN, APP_NAME } from "@/lib/config"
import { createSupabaseAdmin } from "@/lib/supabase/admin"
import type { Metadata } from "next"
import Link from "next/link"
import Article from "./article"

const UNTITLED = "Chat"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ chatId: string }>
}): Promise<Metadata> {
  const { chatId } = await params

  const { data: chat } = await createSupabaseAdmin()
    .from("chats")
    .select("title")
    .eq("public", true)
    .eq("id", chatId)
    .single()

  const title = chat?.title || UNTITLED
  const description = `A chat shared from ${APP_NAME}.`

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "article",
      url: `${APP_DOMAIN}/share/${chatId}`,
      // Next drops app/opengraph-image.jpg from pages that set openGraph.
      images: `${APP_DOMAIN}/opengraph-image.jpg`,
    },
    twitter: { card: "summary_large_image", title, description },
  }
}

export default async function ShareChat({
  params,
}: {
  params: Promise<{ chatId: string }>
}) {
  const { chatId } = await params

  const { data: chat } = await createSupabaseAdmin()
    .from("chats")
    .select("title, created_at, messages(id, role, content, parts)")
    .eq("public", true)
    .eq("id", chatId)
    .order("seq", { referencedTable: "messages", ascending: true })
    .single()

  if (!chat) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 px-6">
        <h1 className="text-2xl font-medium">This chat is unavailable</h1>
        <p className="text-muted-foreground">
          The link may be private or no longer available.
        </p>
        <Link href="/" className="underline">
          Open {APP_NAME}
        </Link>
      </main>
    )
  }

  if (!chat.created_at) throw new Error("Shared chat has no creation date")

  return (
    <Article
      date={chat.created_at}
      title={chat.title || UNTITLED}
      subtitle={`Shared from a conversation in ${APP_NAME}`}
      messages={chat.messages}
    />
  )
}
