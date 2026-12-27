import { useCallback, useEffect, useState } from "react"

const guestKey = "niro:guest-draft"

function draftKey(userId?: string, chatId?: string | null, projectId?: string) {
  if (!userId) return guestKey
  const destination = chatId
    ? `chat:${chatId}`
    : projectId
      ? `project:${projectId}`
      : "home"
  return `niro:${userId}:draft:${destination}`
}

export function clearUserDrafts(userId: string) {
  for (const storage of [localStorage, sessionStorage]) {
    for (const key of Object.keys(storage)) {
      if (
        key.startsWith(`niro:${userId}:`) ||
        key.startsWith("chat-draft-") ||
        key === guestKey
      ) {
        storage.removeItem(key)
      }
    }
  }
}

export function useChatDraft(
  chatId: string | null,
  userId?: string,
  projectId?: string
) {
  const key = draftKey(userId, chatId, projectId)
  const [draft, setDraft] = useState({ key, value: "" })

  useEffect(() => {
    localStorage.removeItem("chat-draft-new")
    const storage = userId ? localStorage : sessionStorage
    const url = new URL(window.location.href)
    if (userId && !chatId && !projectId && url.searchParams.has("signedIn")) {
      const guest = sessionStorage.getItem(guestKey)
      if (guest) {
        const previous = storage.getItem(key)
        storage.setItem(key, previous ? `${previous}\n\n${guest}` : guest)
        sessionStorage.removeItem(guestKey)
      }
      url.searchParams.delete("signedIn")
      window.history.replaceState(null, "", url)
    }
    setDraft({ key, value: storage.getItem(key) ?? "" })
  }, [key, userId, chatId, projectId])

  const setDraftValue = useCallback(
    (value: string) => {
      const storage = userId ? localStorage : sessionStorage
      if (value) storage.setItem(key, value)
      else storage.removeItem(key)
      setDraft({ key, value })
    },
    [key, userId]
  )

  return { draftValue: draft.key === key ? draft.value : "", setDraftValue }
}
