"use client"

import { usePathname } from "next/navigation"
import { createContext, use, useMemo, type ReactNode } from "react"

type ActiveChat = { chatId: string | null }

const ActiveChatContext = createContext<ActiveChat>({ chatId: null })

export function ActiveChatProvider({
  children,
}: {
  children: ReactNode
}): React.JSX.Element {
  const chatId = usePathname().match(/^\/c\/([^/]+)$/)?.[1] ?? null
  const activeChat = useMemo(() => ({ chatId }), [chatId])

  return (
    <ActiveChatContext.Provider value={activeChat}>
      {children}
    </ActiveChatContext.Provider>
  )
}

export function useActiveChat(): ActiveChat {
  return use(ActiveChatContext)
}
