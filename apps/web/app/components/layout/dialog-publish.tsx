"use client"

import { Button, buttonVariants } from "@/components/ui/button"
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { TooltipContent } from "@/components/ui/tooltip"
import { useActiveChat } from "@/lib/chat-store/active-chat/provider"
import { useChats } from "@/lib/chat-store/chats/provider"
import type { Chat } from "@/lib/chat-store/types"
import { APP_DOMAIN } from "@/lib/config"
import { createClient } from "@/lib/supabase/client"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"
import { Copy, Globe, LockSimple } from "@phosphor-icons/react"
import { Dialog, DialogClose, DialogTrigger } from "@ui-sdk/react/dialog"
import { Tooltip, TooltipTrigger } from "@ui-sdk/react/tooltip"
import { useEffect, useState } from "react"
import { SiX } from "react-icons/si"

export function DialogPublish() {
  const { chatId } = useActiveChat()
  const { chats, refresh } = useChats()
  const chat = chats.find(({ id }) => id === chatId)
  if (
    !chat ||
    (!chat.public && (chat.project_id || chat.hasMessages === false))
  )
    return null
  return <ShareDialog key={chat.id} chat={chat} refresh={refresh} />
}

function ShareDialog({
  chat,
  refresh,
}: {
  chat: Chat
  refresh: () => Promise<void>
}) {
  const chatId = chat.id
  const [open, setOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [preview, setPreview] = useState<string>()

  useEffect(() => {
    if (!open || chat.public) return
    let active = true
    createClient()
      .from("messages")
      .select("content")
      .eq("chat_id", chatId)
      .order("seq")
      .limit(1)
      .then(({ data, error }) => {
        if (active)
          setPreview(
            error ? "Preview unavailable" : (data?.[0]?.content ?? undefined)
          )
      })
    return () => {
      active = false
    }
  }, [open, chatId, chat.public])

  const triggerLabel = chat.public ? "Manage public link" : "Share chat"
  const origin =
    typeof window === "undefined" ? APP_DOMAIN : window.location.origin
  const publicLink = `${origin}/share/${chatId}`

  const updateAccess = async () => {
    const wasPublic = chat.public
    setIsSaving(true)
    try {
      const { error } = await createClient()
        .from("chats")
        .update({ public: !chat.public })
        .eq("id", chat.id)
        .select("id")
        .single()
      if (error) throw error
      await refresh()
      if (wasPublic) {
        setOpen(false)
        toast({ title: "Chat is private", status: "success" })
      }
    } catch {
      toast({ title: "Couldn't update chat sharing.", status: "error" })
    } finally {
      setIsSaving(false)
    }
  }

  const shareOnX = () => {
    const url = new URL("https://x.com/intent/tweet")
    url.searchParams.set("url", publicLink)
    window.open(url, "_blank", "noopener,noreferrer")
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicLink)
      toast({ title: "Link copied", status: "success" })
    } catch {
      toast({
        title: "Couldn't copy the link. Select it and copy it manually.",
        status: "error",
      })
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      presentation="auto"
      dismissible={!isSaving}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <DialogTrigger
              render={
                <button
                  type="button"
                  aria-label={triggerLabel}
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "icon" }),
                    "bg-background text-muted-foreground hover:bg-muted hover:text-foreground rounded-full"
                  )}
                >
                  {chat.project_id ? (
                    <LockSimple aria-hidden className="size-5" />
                  ) : (
                    <Globe
                      aria-hidden
                      className="size-5"
                      weight={chat.public ? "fill" : "regular"}
                    />
                  )}
                </button>
              }
            />
          }
        />
        <TooltipContent>{triggerLabel}</TooltipContent>
      </Tooltip>
      <DialogContent
        initialFocus="content"
        className="max-h-[85dvh] grid-cols-1 overflow-y-auto sm:max-w-[500px]"
      >
        {chat.public ? (
          <>
            <DialogHeader>
              <DialogTitle>This chat is public</DialogTitle>
              <DialogDescription>
                Anyone with the link can read this chat and new replies.{" "}
                <Button
                  variant="link"
                  className="h-auto p-0 underline"
                  onClick={updateAccess}
                  disabled={isSaving}
                  data-agent-confirm="Revokes public access"
                >
                  {isSaving ? "Saving…" : "Make private"}
                </Button>
              </DialogDescription>
            </DialogHeader>
            <div className="flex">
              <Input
                aria-label="Public link"
                value={publicLink}
                readOnly
                onFocus={(event) => event.currentTarget.select()}
                className="rounded-r-none border-r-0"
              />
              <Button
                variant="outline"
                aria-label="Copy link"
                className="rounded-l-none"
                onClick={copyLink}
              >
                <Copy aria-hidden className="size-4" />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <a
                href={publicLink}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: "outline" })}
              >
                View Page
              </a>
              <Button aria-label="Share on X" onClick={shareOnX}>
                Share on <SiX aria-hidden />
              </Button>
            </div>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Share this chat?</DialogTitle>
              <DialogDescription>
                Anyone with the link can read the entire chat, including future
                replies.
              </DialogDescription>
            </DialogHeader>
            <div className="min-w-0 text-sm">
              <p className="truncate font-medium">{chat.title}</p>
              {preview && (
                <p className="text-muted-foreground line-clamp-2 [overflow-wrap:anywhere]">
                  {preview}
                </p>
              )}
            </div>
            <DialogFooter>
              <DialogClose
                disabled={isSaving}
                render={<Button variant="outline">Cancel</Button>}
              />
              <Button
                onClick={updateAccess}
                disabled={isSaving}
                data-agent-confirm="Publishes this chat and future replies"
              >
                {isSaving ? "Saving…" : "Create public link"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
