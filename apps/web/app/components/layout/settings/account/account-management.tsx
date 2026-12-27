"use client"

import { Button } from "@/components/ui/button"
import { useChats } from "@/lib/chat-store/chats/provider"
import { clearUserDrafts } from "@/lib/hooks/use-chat-draft"
import { toast } from "@/lib/toast"
import { useUser } from "@/lib/user-store/provider"
import { SignOut } from "@phosphor-icons/react"
import { useRouter } from "next/navigation"
import { useTransition } from "react"

export function AccountManagement(): React.JSX.Element | null {
  const { user, signOut } = useUser()
  const { resetChats } = useChats()
  const { push } = useRouter()
  const [isSigningOut, startSigningOut] = useTransition()

  if (!user) return null

  const signOutOfDevice = async () => {
    try {
      await signOut()
    } catch (error) {
      console.error("Failed to sign out:", error)
      toast({ title: "Failed to sign out", status: "error" })
      return
    }
    clearUserDrafts(user.id)
    resetChats()
    push("/")
  }

  return (
    <section className="flex items-center justify-between gap-3">
      <div>
        <h3 className="text-sm font-medium">Account</h3>
        <p className="text-muted-foreground text-xs">
          Sign out on this device only
        </p>
      </div>
      <Button
        size="sm"
        className="gap-2"
        disabled={isSigningOut}
        onClick={() => startSigningOut(signOutOfDevice)}
      >
        <SignOut aria-hidden />
        Sign out
      </Button>
    </section>
  )
}
