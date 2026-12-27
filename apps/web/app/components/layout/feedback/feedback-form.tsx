"use client"

import { Button } from "@/components/ui/button"
import { APP_NAME } from "@/lib/config"
import { createClient } from "@/lib/supabase/client"
import { toast } from "@/lib/toast"
import { CaretLeft, CircleNotch, SealCheck } from "@phosphor-icons/react"
import { Textarea } from "@ui-sdk/react/textarea"
import { AnimatePresence, m } from "motion/react"
import { useEffect, useRef, useState, type FormEvent } from "react"

const THANKS_DURATION_MS = 2500

const swapTransition = { duration: 0.2, ease: "easeOut" } as const
const labelSwap = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
  transition: swapTransition,
}
const panelSwap = {
  initial: { opacity: 0, y: 10, filter: "blur(2px)" },
  animate: { opacity: 1, y: 0, filter: "blur(0px)" },
  exit: { opacity: 0, y: -10, filter: "blur(2px)" },
  transition: swapTransition,
}

type FeedbackFormProps = {
  userId: string
  setIsOpen: (isOpen: boolean) => void
}

export function FeedbackForm({
  userId,
  setIsOpen,
}: FeedbackFormProps): React.JSX.Element {
  const [message, setMessage] = useState("")
  const [status, setStatus] = useState<"editing" | "sending" | "sent">(
    "editing"
  )
  const isSending = status === "sending"

  async function sendFeedback(event: FormEvent) {
    event.preventDefault()
    setStatus("sending")
    try {
      const { error } = await createClient()
        .from("feedback")
        .insert({ message, user_id: userId })
      if (error) throw error
      setStatus("sent")
    } catch (error) {
      console.error("Couldn't send feedback:", error)
      setStatus("editing")
      toast({
        title: "Couldn't send your feedback. Try again.",
        status: "error",
      })
    }
  }

  return (
    <div className="relative h-50 overflow-hidden">
      <AnimatePresence initial={false}>
        {status === "sent" ? (
          <m.div key="thanks" className="absolute inset-0" {...panelSwap}>
            <FeedbackThanks setIsOpen={setIsOpen} />
          </m.div>
        ) : (
          <m.form
            key="form"
            className="absolute inset-0 flex flex-col"
            onSubmit={sendFeedback}
            {...panelSwap}
          >
            <Textarea
              aria-label="Feedback message"
              placeholder={`What would make ${APP_NAME} better?`}
              value={message}
              onValueChange={setMessage}
              disabled={isSending}
              className="placeholder:text-muted-foreground min-h-0 flex-1 resize-none bg-transparent px-4 pt-3.5 text-sm outline-none disabled:opacity-50"
            />
            <div className="flex justify-between p-3">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close"
                disabled={isSending}
                className="size-8 rounded-lg"
                onClick={() => setIsOpen(false)}
              >
                <CaretLeft aria-hidden />
              </Button>
              <Button
                type="submit"
                variant="outline"
                size="sm"
                aria-label="Submit feedback"
                disabled={isSending || !message.trim()}
                className="rounded-lg"
              >
                <AnimatePresence initial={false} mode="popLayout">
                  <m.span
                    key={status}
                    className="flex items-center gap-1.5"
                    {...labelSwap}
                  >
                    {isSending ? (
                      <>
                        <CircleNotch aria-hidden className="animate-spin" />
                        Sending…
                      </>
                    ) : (
                      "Send"
                    )}
                  </m.span>
                </AnimatePresence>
              </Button>
            </div>
          </m.form>
        )}
      </AnimatePresence>
    </div>
  )
}

function FeedbackThanks({ setIsOpen }: Pick<FeedbackFormProps, "setIsOpen">) {
  const thanks = useRef<HTMLDivElement>(null)

  useEffect(() => thanks.current?.focus(), [])

  useEffect(() => {
    const timer = setTimeout(() => setIsOpen(false), THANKS_DURATION_MS)
    return () => clearTimeout(timer)
  }, [setIsOpen])

  return (
    <div
      ref={thanks}
      role="status"
      tabIndex={-1}
      className="flex h-full flex-col items-center justify-center px-4 text-center text-sm outline-none"
    >
      <span className="mb-3 rounded-full bg-green-500/10 p-1">
        <SealCheck aria-hidden className="size-6 text-green-600" />
      </span>
      <p className="font-medium">Thanks for your feedback</p>
      <p className="text-muted-foreground mt-1">
        It helps us improve {APP_NAME}.
      </p>
    </div>
  )
}
