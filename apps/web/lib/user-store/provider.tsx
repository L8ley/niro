"use client"

import type { Features } from "@/lib/features"
import { toast } from "@/lib/toast"
import {
  fetchUserProfile,
  saveFavoriteModels,
  signOutUser,
  subscribeToUserUpdates,
} from "@/lib/user-store/api"
import type { UserProfile } from "@/lib/user/types"
import type { Tables } from "@niro/shared/database.types"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react"

type UserContextType = {
  features: Features
  isBillingEnabled: boolean
  isTaxAddedAtCheckout: boolean
  user: UserProfile | null
  refreshUser: () => Promise<void>
  signOut: () => Promise<void>
  updateFavoriteModels: (
    update: (favoriteIds: string[]) => string[],
    mode?: "debounced"
  ) => void
}

const UserContext = createContext<UserContextType | null>(null)

const USER_QUERY_KEY = ["user"]
const FAVORITE_REORDER_DELAY_MS = 500

type FavoriteSave = {
  userId: string
  savedFavorites: UserProfile["favorite_models"]
  latestEdit: string[]
  timer?: ReturnType<typeof setTimeout>
}

function applyUserRow(
  profile: UserProfile,
  row: Partial<Tables<"users">>
): UserProfile {
  return {
    ...profile,
    ...row,
    // These columns are usually empty. The sign-in account has the values.
    display_name: row.display_name || profile.display_name,
    profile_image: row.profile_image || profile.profile_image,
  }
}

export function UserProvider({
  initialUser,
  features,
  isBillingEnabled,
  isTaxAddedAtCheckout,
  children,
}: {
  initialUser: UserProfile | null
  features: Features
  isBillingEnabled: boolean
  isTaxAddedAtCheckout: boolean
  children: ReactNode
}): React.JSX.Element {
  const queryClient = useQueryClient()
  const favoriteSave = useRef<FavoriteSave | null>(null)

  const { data: user = null } = useQuery<UserProfile | null>({
    queryKey: USER_QUERY_KEY,
    queryFn: async () => {
      if (!initialUser) return null
      const pendingSave = favoriteSave.current
      const row = await fetchUserProfile(initialUser.id)
      if (!row) return null

      const profile = applyUserRow(initialUser, row)
      const current = queryClient.getQueryData<UserProfile | null>(
        USER_QUERY_KEY
      )

      if (pendingSave?.userId === profile.id && current?.id === profile.id) {
        return { ...profile, favorite_models: current.favorite_models }
      }
      return profile
    },
    enabled: !!initialUser?.id,
    initialData: initialUser,
  })

  // A mutation waits while offline. Supabase would end the session and still
  // report a failure.
  const { mutateAsync: signOut } = useMutation({
    mutationFn: signOutUser,
    onSuccess: async () => {
      clearTimeout(favoriteSave.current?.timer)
      favoriteSave.current = null
      await queryClient.cancelQueries({ queryKey: USER_QUERY_KEY })
      queryClient.setQueryData<UserProfile | null>(USER_QUERY_KEY, null)
    },
  })

  useEffect(() => {
    if (!user?.id) return

    return subscribeToUserUpdates(user.id, (newData) => {
      queryClient.setQueryData<UserProfile | null>(USER_QUERY_KEY, (old) => {
        if (old?.id !== user.id) return old

        const updated = applyUserRow(old, newData)
        const pendingSave = favoriteSave.current
        if (pendingSave?.userId !== old.id) return updated

        if (newData.favorite_models !== undefined) {
          pendingSave.savedFavorites = newData.favorite_models
        }
        return { ...updated, favorite_models: old.favorite_models }
      })
    })
  }, [user?.id, queryClient])

  useEffect(() => {
    return () => {
      clearTimeout(favoriteSave.current?.timer)
      favoriteSave.current = null
    }
  }, [])

  const { mutate: saveFavorites } = useMutation({
    // Each write replaces the full list. Serialize writes for this user.
    scope: { id: `favorites-${user?.id}` },
    mutationFn: ({ userId, ids }: { userId: string; ids: string[] }) =>
      saveFavoriteModels(userId, ids),
    onSettled: (_, error, { userId, ids }) => {
      const pending = favoriteSave.current
      if (pending?.userId !== userId) return
      if (!error) pending.savedFavorites = ids
      if (pending.latestEdit !== ids) return
      favoriteSave.current = null
      if (!error) return

      queryClient.setQueryData<UserProfile | null>(USER_QUERY_KEY, (old) =>
        old?.id === userId
          ? { ...old, favorite_models: pending.savedFavorites }
          : old
      )
      toast({
        title: "Couldn't save your favorite models",
        description: error.message,
      })
    },
  })

  const updateFavoriteModels = useCallback<
    UserContextType["updateFavoriteModels"]
  >(
    (update, mode) => {
      void queryClient.cancelQueries({ queryKey: USER_QUERY_KEY })
      const profile = queryClient.getQueryData<UserProfile | null>(
        USER_QUERY_KEY
      )
      if (!profile) return

      const ids = update(profile.favorite_models ?? [])
      const pending = favoriteSave.current
      clearTimeout(pending?.timer)
      const save = () => saveFavorites({ userId: profile.id, ids })
      favoriteSave.current = {
        userId: profile.id,
        savedFavorites:
          pending?.userId === profile.id
            ? pending.savedFavorites
            : profile.favorite_models,
        latestEdit: ids,
        timer:
          mode === "debounced"
            ? setTimeout(save, FAVORITE_REORDER_DELAY_MS)
            : undefined,
      }
      queryClient.setQueryData(USER_QUERY_KEY, {
        ...profile,
        favorite_models: ids,
      })
      if (mode !== "debounced") save()
    },
    [queryClient, saveFavorites]
  )

  const refreshUser = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: USER_QUERY_KEY })
  }, [queryClient])

  const contextValue = useMemo(
    () => ({
      features,
      isBillingEnabled,
      isTaxAddedAtCheckout,
      user,
      refreshUser,
      signOut,
      updateFavoriteModels,
    }),
    [
      features,
      isBillingEnabled,
      isTaxAddedAtCheckout,
      user,
      refreshUser,
      signOut,
      updateFavoriteModels,
    ]
  )

  return (
    <UserContext.Provider value={contextValue}>{children}</UserContext.Provider>
  )
}

export function useUser(): UserContextType {
  const context = use(UserContext)
  if (!context) throw new Error("useUser needs a UserProvider above it")
  return context
}
