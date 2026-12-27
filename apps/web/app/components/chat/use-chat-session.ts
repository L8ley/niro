import { useActiveChat } from "@/lib/chat-store/active-chat/provider"
import { useChats } from "@/lib/chat-store/chats/provider"
import { deleteMessageForChat } from "@/lib/chat-store/messages/api"
import { loadChatMessages } from "@/lib/chat-store/messages/load"
import { createChatTransport } from "@/lib/chat-transport"
import { MESSAGE_MAX_LENGTH } from "@/lib/config"
import { getDisabledConnectors } from "@/lib/connectors/client"
import { useChatDraft } from "@/lib/hooks/use-chat-draft"
import { createClient } from "@/lib/supabase/client"
import { toast } from "@/lib/toast"
import { getImageGenEnabled } from "@/lib/tools/image-generation-client"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { useUser } from "@/lib/user-store/provider"
import { useChat } from "@ai-sdk/react"
import type { UIMessage } from "ai"
import { useSearchParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { PendingTurn } from "./pending-turn"
import { useFileUpload } from "./use-file-upload"
import { useModel } from "./use-model"
import { usePendingTurn } from "./use-pending-turn"

type QuotedText = { text: string; messageId: string }

type UseChatSessionProps = {
  initialMessages: UIMessage[]
  projectId?: string
  onAuthRequired?: () => void
}

export function useChatSession({
  initialMessages,
  projectId,
  onAuthRequired,
}: UseChatSessionProps) {
  const { chatId } = useActiveChat()
  const {
    chats,
    createNewChat,
    updateChatModel,
    bumpChat,
    isLoading: isChatsLoading,
  } = useChats()
  const { user } = useUser()
  const { preferences } = useUserPreferences()
  const currentChat = useMemo(
    () => (chatId ? (chats.find((chat) => chat.id === chatId) ?? null) : null),
    [chatId, chats]
  )

  const [draftChatId, setDraftChatId] = useState(() => crypto.randomUUID())
  const activeChatId = chatId ?? draftChatId

  useEffect(() => {
    if (chatId === draftChatId) setDraftChatId(crypto.randomUUID())
  }, [chatId, draftChatId])

  const {
    files,
    uploadFailure,
    handleFileUploads,
    handleFileUpload,
    handleFileRemove,
  } = useFileUpload()
  const { selectedModel, handleModelChange } = useModel({
    currentChat,
    user,
    updateChatModel,
    chatId,
  })
  const isAuthenticated = Boolean(user)
  const prompt = useSearchParams().get("prompt")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [enableSearch, setEnableSearch] = useState(true)
  const [quotedText, setQuotedText] = useState<QuotedText | null>(null)
  const hasSentFirstMessageRef = useRef(false)
  const { draftValue: input, setDraftValue: setInput } = useChatDraft(
    chatId,
    user?.id,
    projectId
  )

  const pendingTurn = usePendingTurn(
    `niro:${user?.id}:pending:${activeChatId}`,
    initialMessages
  )
  const { failure } = pendingTurn
  const sending = useRef(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const replacement = useRef<{ chatId: string; messages: UIMessage[] } | null>(
    null
  )
  // The SDK's setMessages always targets the currently open chat.
  const openChatId = useRef(activeChatId)
  useEffect(() => {
    openChatId.current = activeChatId
  }, [activeChatId])

  const handleError = (error: Error) => {
    const message = pendingTurn.fail(error)
    if (message) toast({ title: message, status: "error" })
  }

  const { messages, sendMessage, status, regenerate, stop, setMessages } =
    useChat({
      id: activeChatId,
      transport: createChatTransport(),
      experimental_throttle: 25,
      messages: initialMessages,
      onError: handleError,
      onFinish: ({ isAbort, isError, isDisconnect, finishReason }) => {
        const previous = replacement.current
        if (previous && previous.chatId !== activeChatId) return
        if (
          isAbort ||
          isError ||
          isDisconnect ||
          !finishReason ||
          finishReason === "error"
        ) {
          if (previous) setMessages(previous.messages)
          if (!isError) {
            handleError(
              new Error(
                isAbort ? "Reply stopped." : "This reply was interrupted."
              )
            )
          }
          return
        }
        pendingTurn.clear()
        bumpChat(activeChatId)
      },
    })

  useEffect(() => {
    if (!prompt) return
    const url = new URL(window.location.href)
    url.searchParams.delete("prompt")
    window.history.replaceState(null, "", url)
    setInput(prompt)
  }, [prompt, setInput])

  useEffect(() => () => void stop(), [stop])

  const ensureChatExists = useCallback(async () => {
    if (!isAuthenticated) {
      onAuthRequired?.()
      return null
    }

    if (chatId || chats.some((chat) => chat.id === activeChatId))
      return activeChatId

    try {
      const newChat = await createNewChat({
        id: activeChatId,
        model: selectedModel,
        projectId,
      })

      if (!newChat) return null
      return newChat.id
    } catch {
      toast({ title: "Failed to create chat", status: "error" })
      return null
    }
  }, [
    activeChatId,
    chatId,
    chats,
    createNewChat,
    isAuthenticated,
    onAuthRequired,
    projectId,
    selectedModel,
  ])

  const buildRequestBody = useCallback(
    (targetChatId: string) => ({
      chatId: targetChatId,
      model: selectedModel,
      enableSearch: enableSearch && isAuthenticated,
      enableImageGen: getImageGenEnabled(),
      disabledConnectors: getDisabledConnectors(),
      memoryEnabled: preferences.memoryEnabled,
    }),
    [enableSearch, isAuthenticated, preferences.memoryEnabled, selectedModel]
  )

  const isGenerating = status === "submitted" || status === "streaming"

  const discard = () => {
    if (!failure || sending.current) return
    setMessages((previous) => {
      const index = previous.findIndex(
        (message) => message.id === failure.turn.id
      )
      return index < 0 ? previous : previous.slice(0, index)
    })
    pendingTurn.clear()
  }

  const submit = async (retry?: PendingTurn) => {
    if (sending.current || isGenerating || (failure && !retry)) return
    const text = retry?.text ?? input
    if (!text.trim()) return
    if (text.length > MESSAGE_MAX_LENGTH) {
      toast({
        title: `Please shorten your message to ${MESSAGE_MAX_LENGTH} characters.`,
        status: "error",
      })
      return
    }
    sending.current = true
    setIsSubmitting(true)
    try {
      const target = await ensureChatExists()
      if (!target) return
      if (retry) {
        const history = await loadChatMessages(createClient(), target)
        if (history.some((message) => message.id === retry.id)) {
          setMessages(history)
          pendingTurn.clear()
          bumpChat(target)
          return
        }
      }
      const attachments =
        retry?.attachments ?? (await handleFileUploads(target))
      if (!attachments) return

      const turn = retry ?? { id: crypto.randomUUID(), text, attachments }
      pendingTurn.begin(turn)
      if (!retry) setInput("")
      hasSentFirstMessageRef.current = true
      if (!chatId) window.history.pushState(null, "", `/c/${target}`)

      const parts: UIMessage["parts"] = [{ type: "text", text }]
      for (const file of attachments) {
        parts.push({
          type: "file",
          filename: file.name,
          url: file.url,
          mediaType: file.contentType,
        })
      }
      const identity = messages.some((message) => message.id === turn.id)
        ? { messageId: turn.id }
        : { id: turn.id }
      await sendMessage(
        { ...identity, parts },
        { body: buildRequestBody(target) }
      )
    } catch (error) {
      handleError(
        error instanceof Error ? error : new Error("Failed to send message")
      )
    } finally {
      sending.current = false
      setIsSubmitting(false)
    }
  }

  const canChangeMessages =
    isAuthenticated && !isSubmitting && !isGenerating && !isDeleting && !failure

  const handleDelete = useCallback(
    (id: string) => {
      if (!canChangeMessages || sending.current) return
      sending.current = true
      setIsDeleting(true)
      setMessages((previous) => previous.filter((message) => message.id !== id))
      deleteMessageForChat(activeChatId, id)
        .catch(() => {
          if (openChatId.current === activeChatId) setMessages(messages)
          toast({ title: "Failed to delete message", status: "error" })
        })
        .finally(() => {
          sending.current = false
          setIsDeleting(false)
        })
    },
    [activeChatId, canChangeMessages, messages, setMessages]
  )

  const replaceReply = useCallback(
    async (edit?: { id: string; text: string }) => {
      if (!canChangeMessages || sending.current) return
      const original =
        edit && messages.find((message) => message.id === edit.id)
      if (edit && !original) return

      sending.current = true
      replacement.current = { chatId: activeChatId, messages }
      try {
        const options = { body: buildRequestBody(activeChatId) }
        if (original && edit) {
          await sendMessage(
            {
              messageId: original.id,
              parts: original.parts.map((part) =>
                part.type === "text" ? { ...part, text: edit.text } : part
              ),
            },
            options
          )
        } else {
          await regenerate(options)
        }
      } catch {
        if (openChatId.current === activeChatId) setMessages(messages)
        toast({ title: "Couldn't replace the reply.", status: "error" })
      } finally {
        replacement.current = null
        sending.current = false
      }
    },
    [
      activeChatId,
      buildRequestBody,
      canChangeMessages,
      messages,
      regenerate,
      sendMessage,
      setMessages,
    ]
  )

  const handleQuote = useCallback(
    (text: string, messageId: string) => setQuotedText({ text, messageId }),
    []
  )

  const conversation = useMemo(
    () => ({
      messages:
        failure && messages.at(-1)?.id === failure.turn.id
          ? messages.slice(0, -1)
          : messages,
      projectId: currentChat?.project_id ?? projectId,
      status,
      canChangeMessages,
      onDelete: handleDelete,
      onEdit: (id: string, text: string) => replaceReply({ id, text }),
      onReload: () => replaceReply(),
      onQuote: handleQuote,
    }),
    [
      messages,
      failure,
      currentChat?.project_id,
      projectId,
      status,
      canChangeMessages,
      handleDelete,
      replaceReply,
      handleQuote,
    ]
  )

  const composer = {
    value: input,
    onValueChange: setInput,
    onSend: () => submit(),
    isSubmitting,
    isDeleting,
    files,
    uploadFailure,
    onFileUpload: handleFileUpload,
    onFileRemove: handleFileRemove,
    recovery: failure
      ? { failure, onRetry: submit, onDiscard: discard }
      : undefined,
    hasSuggestions:
      !projectId &&
      preferences.promptSuggestions &&
      !chatId &&
      messages.length === 0,
    onSelectModel: handleModelChange,
    selectedModel,
    isUserAuthenticated: isAuthenticated,
    stop,
    status,
    setEnableSearch,
    enableSearch,
    quotedText,
  }

  const lifecycle = useMemo(
    () => ({
      chatId,
      hasActiveChat: Boolean(currentChat),
      hasSentFirstMessage: hasSentFirstMessageRef.current,
      isChatsLoading,
      isEmpty: messages.length === 0,
      isSubmitting,
      status,
    }),
    [chatId, currentChat, isChatsLoading, isSubmitting, messages.length, status]
  )

  return { conversation, composer, lifecycle }
}
