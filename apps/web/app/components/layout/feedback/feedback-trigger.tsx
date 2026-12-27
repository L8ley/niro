"use client"

import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { useUser } from "@/lib/user-store/provider"
import { Question } from "@phosphor-icons/react"
import { useState } from "react"
import { ResponsiveDialog } from "../responsive-dialog"
import { FeedbackForm } from "./feedback-form"

export function FeedbackTrigger(): React.JSX.Element | null {
  const { user } = useUser()
  const [isOpen, setIsOpen] = useState(false)

  if (!user) return null

  return (
    <ResponsiveDialog
      title="Feedback"
      trigger={
        <DropdownMenuItem>
          <Question aria-hidden />
          Feedback
        </DropdownMenuItem>
      }
      open={isOpen}
      setOpen={setIsOpen}
      closeClassName="top-3.5 right-3"
    >
      <FeedbackForm userId={user.id} setIsOpen={setIsOpen} />
    </ResponsiveDialog>
  )
}
