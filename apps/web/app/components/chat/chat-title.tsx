import { NEW_CHAT_TITLE } from "@/lib/config"
import { STANDARD_TRANSITION_SECONDS } from "@/lib/motion"
import {
  AnimatePresence,
  m,
  useIsPresent,
  useReducedMotion,
} from "motion/react"
import { useState } from "react"

export function ChatTitle({ title }: { title: string }): React.ReactNode {
  const [startedAsNew] = useState(title === NEW_CHAT_TITLE)
  const shouldReduceMotion = useReducedMotion()
  if (!startedAsNew || shouldReduceMotion) return title

  return (
    <span className="grid min-w-0">
      <AnimatePresence initial={false}>
        <TitleText
          key={title === NEW_CHAT_TITLE ? "draft" : "saved"}
          title={title}
        />
      </AnimatePresence>
    </span>
  )
}

function TitleText({ title }: { title: string }) {
  const isPresent = useIsPresent()
  return (
    <m.span
      aria-hidden={!isPresent}
      className="col-start-1 row-start-1 truncate"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: STANDARD_TRANSITION_SECONDS }}
    >
      {title}
    </m.span>
  )
}
