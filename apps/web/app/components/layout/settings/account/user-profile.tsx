"use client"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { useUser } from "@/lib/user-store/provider"
import { User } from "@phosphor-icons/react"

export function UserProfile(): React.JSX.Element | null {
  const { user } = useUser()
  if (!user) return null

  return (
    <section>
      <h3 className="mb-3 text-sm font-medium">Profile</h3>
      <div className="flex items-center gap-4">
        <Avatar className="size-12" aria-hidden="true">
          {user.profile_image && (
            <AvatarImage src={user.profile_image} className="object-cover" />
          )}
          <AvatarFallback>
            {user.profile_image ? (
              user.display_name.charAt(0)
            ) : (
              <User className="text-muted-foreground size-12" />
            )}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 text-sm">
          <p className="truncate font-medium">{user.display_name}</p>
          <p className="text-muted-foreground truncate">{user.email}</p>
        </div>
      </div>
    </section>
  )
}
