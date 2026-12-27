"use client"

import {
  deleteChat,
  fetchChats,
  insertChat,
  subscribeToChatUpdates,
  updateChat,
} from "@/lib/chat-store/chats/api"
import type { Chat } from "@/lib/chat-store/types"
import { NEW_CHAT_TITLE } from "@/lib/config"
import { toast } from "@/lib/toast"
import type { Tables } from "@niro/shared/database.types"
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"

type ChatActions = {
  refresh: () => Promise<void>
  updateTitle: (id: string, title: string) => Promise<void>
  deleteChat: (
    id: string,
    currentChatId?: string,
    redirect?: () => void
  ) => Promise<void>
  createNewChat: (chat: {
    id: string
    model: string
    projectId?: string
  }) => Promise<Chat | undefined>
  updateChatModel: (id: string, model: string) => void
  bumpChat: (id: string) => void
  resetChats: () => void
}

type ChatStore = ChatActions & {
  chats: Chat[]
  history: Chat[]
  isLoading: boolean
}

type ChatChange =
  | { type: "create"; chat: Chat }
  | { type: "delete"; id: string }
  | { type: "rename" | "model"; id: string; fields: Partial<Tables<"chats">> }

// Whoever renames or creates a chat shows their own notice.
const FAILURE_NOTICES: Partial<Record<ChatChange["type"], string>> = {
  delete: "Couldn't delete the chat",
  model: "Couldn't change the model",
}

const ChatsContext = createContext<ChatStore | null>(null)

function editChat(chats: Chat[], id: string, fields: Partial<Chat>): Chat[] {
  return chats.map((chat) => (chat.id === id ? { ...chat, ...fields } : chat))
}

function applyChange(chats: Chat[], change: ChatChange): Chat[] {
  switch (change.type) {
    case "create":
      return [change.chat, ...chats.filter(({ id }) => id !== change.chat.id)]
    case "delete":
      return chats.filter(({ id }) => id !== change.id)
    case "rename":
    case "model":
      return editChat(chats, change.id, change.fields)
  }
}

async function saveChange(change: ChatChange): Promise<Chat | undefined> {
  switch (change.type) {
    case "create":
      return insertChat(change.chat)
    case "delete":
      await deleteChat(change.id)
      return
    case "rename":
    case "model":
      await updateChat(change.id, change.fields)
  }
}

function getActivityTime({ updated_at }: Chat): number {
  return updated_at ? Date.parse(updated_at) : 0
}

export function ChatsProvider({
  userId,
  children,
}: {
  userId?: string
  children: ReactNode
}): React.JSX.Element {
  const queryClient = useQueryClient()
  const queryKey = useMemo(() => ["chats", userId], [userId])
  const [unsavedChanges, setUnsavedChanges] = useState<ChatChange[]>([])

  const { data: loadedChats, isLoadingError } = useQuery({
    queryKey,
    queryFn: userId ? () => fetchChats(userId) : skipToken,
  })

  useEffect(() => {
    if (isLoadingError)
      toast({ title: "Couldn't load your chats", status: "error" })
  }, [isLoadingError])

  const updateLoadedChats = useCallback(
    (update: (chats: Chat[]) => Chat[]) => {
      // Until the first list arrives there's nothing to update, and storing an
      // empty list would look like the person has no chats.
      queryClient.setQueryData<Chat[]>(
        queryKey,
        (loaded) => loaded && update(loaded)
      )
    },
    [queryClient, queryKey]
  )

  const { mutate: save, mutateAsync: saveAndWait } = useMutation({
    mutationFn: saveChange,
    onMutate: (change) => {
      setUnsavedChanges((changes) => [...changes, change])
    },
    onSuccess: async (savedChat, change) => {
      // A list requested before the save finished may not include it.
      await queryClient.cancelQueries({ queryKey })
      updateLoadedChats((chats) =>
        applyChange(
          chats,
          savedChat ? { type: "create", chat: savedChat } : change
        )
      )
    },
    onError: (_, { type }) => {
      const title = FAILURE_NOTICES[type]
      if (title) toast({ title, status: "error" })
    },
    onSettled: (_data, _error, change) => {
      setUnsavedChanges((changes) =>
        changes.filter((unsaved) => unsaved !== change)
      )
      void queryClient.invalidateQueries({ queryKey })
    },
  })

  useEffect(() => {
    if (!userId) return
    return subscribeToChatUpdates(userId, (row) =>
      updateLoadedChats((chats) => editChat(chats, row.id, row))
    )
  }, [userId, updateLoadedChats])

  const actions = useMemo<ChatActions>(
    () => ({
      refresh: () => queryClient.invalidateQueries({ queryKey }),
      updateTitle: async (id, title) => {
        const updated_at = new Date().toISOString()
        await saveAndWait({ type: "rename", id, fields: { title, updated_at } })
      },
      deleteChat: async (id, currentChatId, redirect) => {
        await saveAndWait({ type: "delete", id })
        if (id === currentChatId) redirect?.()
      },
      createNewChat: async ({ id, model, projectId }) => {
        if (!userId) return
        const now = new Date().toISOString()
        return saveAndWait({
          type: "create",
          chat: {
            id,
            title: NEW_CHAT_TITLE,
            user_id: userId,
            model,
            project_id: projectId ?? null,
            composio_session_id: null,
            public: false,
            created_at: now,
            updated_at: now,
            hasMessages: false,
          },
        })
      },
      updateChatModel: (id, model) =>
        save({ type: "model", id, fields: { model } }),
      bumpChat: (id) => {
        // A list fetched before the reply was saved still counts this chat as empty.
        void queryClient.cancelQueries({ queryKey })
        const loaded = queryClient.getQueryData<Chat[]>(queryKey)
        if (!loaded?.some((chat) => chat.id === id)) {
          void queryClient.invalidateQueries({ queryKey })
          return
        }
        const updated_at = new Date().toISOString()
        updateLoadedChats((chats) =>
          editChat(chats, id, { updated_at, hasMessages: true })
        )
      },
      resetChats: () => {
        void queryClient.cancelQueries({ queryKey })
        setUnsavedChanges([])
        queryClient.setQueryData<Chat[]>(queryKey, [])
      },
    }),
    [queryClient, queryKey, save, saveAndWait, updateLoadedChats, userId]
  )

  const store = useMemo(() => {
    const chats = unsavedChanges
      .reduce(applyChange, loadedChats ?? [])
      .toSorted((a, b) => getActivityTime(b) - getActivityTime(a))
    return {
      chats,
      history: chats.filter(({ hasMessages }) => hasMessages),
      isLoading: Boolean(userId) && !loadedChats,
      ...actions,
    }
  }, [actions, loadedChats, unsavedChanges, userId])

  return <ChatsContext.Provider value={store}>{children}</ChatsContext.Provider>
}

export function useChats(): ChatStore {
  const store = use(ChatsContext)
  if (!store) throw new Error("useChats needs a ChatsProvider above it")
  return store
}
