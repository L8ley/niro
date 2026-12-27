import type { UserPreferences } from "@/lib/user-preference-store/utils"
import type { Tables } from "@niro/shared/database.types"

export type UserProfile = Omit<
  Tables<"users">,
  "display_name" | "profile_image"
> & {
  display_name: string
  profile_image: string
  preferences?: UserPreferences
}
