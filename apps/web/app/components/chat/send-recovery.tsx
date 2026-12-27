import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { MESSAGE_MAX_LENGTH } from "@/lib/config"
import { useState } from "react"
import type { PendingTurn, SendFailure } from "./pending-turn"
import { UsageLimitNotice } from "./usage-limit-notice"

export function SendRecovery({
  failure,
  onRetry,
  onDiscard,
  isRetrying,
  isModelAvailable,
}: {
  failure: SendFailure
  onRetry: (turn: PendingTurn) => void
  onDiscard: () => void
  isRetrying: boolean
  isModelAvailable: boolean
}) {
  const { message, limit, turn } = failure
  const [isEditing, setEditing] = useState(false)
  const [text, setText] = useState(turn.text)

  return (
    <div className="bg-muted/40 mb-2 max-h-[40dvh] space-y-2 overflow-y-auto rounded-2xl border p-3 text-sm">
      {limit ? (
        <UsageLimitNotice notice={limit} />
      ) : (
        <p role="alert" className="font-medium">
          {message}
        </p>
      )}
      {isEditing ? (
        <Textarea
          autoFocus
          aria-label="Edit unsent message"
          maxLength={MESSAGE_MAX_LENGTH}
          value={text}
          onValueChange={setText}
        />
      ) : (
        <p className="text-muted-foreground line-clamp-2 break-words">{text}</p>
      )}
      {turn.attachments.map((file) => (
        <p className="truncate" key={file.url}>
          {file.name}
        </p>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          disabled={isRetrying}
          onClick={onDiscard}
        >
          Discard
        </Button>
        <Button
          className="ml-auto"
          variant="outline"
          size="sm"
          disabled={isRetrying}
          onClick={() => setEditing(!isEditing)}
        >
          {isEditing ? "Done" : "Edit"}
        </Button>
        <Button
          size="sm"
          disabled={isRetrying || !isModelAvailable || !text.trim()}
          onClick={() => onRetry({ ...turn, text })}
        >
          Try again
        </Button>
      </div>
    </div>
  )
}
