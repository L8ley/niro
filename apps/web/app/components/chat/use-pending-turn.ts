import type { UIMessage } from "ai"
import { useEffect, useRef, useState } from "react"
import {
  describeFailure,
  readPendingTurn,
  type PendingTurn,
  type SendFailure,
} from "./pending-turn"

// Keeps an unconfirmed message in localStorage so it survives a reload.
export function usePendingTurn(
  storageKey: string,
  initialMessages: UIMessage[]
) {
  const [failure, setFailure] = useState<SendFailure | null>(null)
  const restoredKey = useRef<string | null>(null)

  const save = (pending: SendFailure) =>
    localStorage.setItem(storageKey, JSON.stringify(pending))

  useEffect(() => {
    if (restoredKey.current === storageKey) return
    restoredKey.current = storageKey
    const pending = readPendingTurn(storageKey)
    if (pending && initialMessages.some(({ id }) => id === pending.turn.id)) {
      localStorage.removeItem(storageKey)
      setFailure(null)
    } else {
      setFailure(pending)
    }
  }, [storageKey, initialMessages])

  const begin = (turn: PendingTurn) => {
    save({ turn, message: "This message was interrupted." })
    setFailure(null)
  }

  const clear = () => {
    localStorage.removeItem(storageKey)
    setFailure(null)
  }

  // Returns the message to show elsewhere when no turn is waiting to be retried.
  const fail = (error: Error): string | null => {
    const details = describeFailure(error)
    const pending = readPendingTurn(storageKey)
    if (!pending) return details.message
    const failed = { turn: pending.turn, ...details }
    save(failed)
    setFailure(failed)
    return null
  }

  return { failure, begin, clear, fail }
}
