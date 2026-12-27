"use client"

import { toast } from "@/lib/toast"
import {
  fetchPreferences,
  readGuestPreferences,
  saveGuestPreferences,
  savePreferences,
} from "@/lib/user-preference-store/api"
import {
  defaultPreferences,
  type LayoutType,
  type UserPreferences,
} from "@/lib/user-preference-store/utils"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  createContext,
  use,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"

type PreferenceStore = {
  preferences: UserPreferences
  setLayout: (layout: LayoutType) => void
  setPromptSuggestions: (enabled: boolean) => void
  setShowToolInvocations: (enabled: boolean) => void
  setMemoryEnabled: (enabled: boolean) => void
  isModelHidden: (modelId: string) => boolean
  isLoading: boolean
}

type PreferenceChange = Partial<UserPreferences>

const FRESH_MS = 5 * 60 * 1000
const LOAD_RETRIES = 2

const PreferencesContext = createContext<PreferenceStore | null>(null)

export function UserPreferencesProvider({
  children,
  userId,
  initialPreferences,
}: {
  children: ReactNode
  userId?: string
  initialPreferences?: UserPreferences
}): React.JSX.Element {
  const queryClient = useQueryClient()
  const queryKey = ["user-preferences", userId]
  const [unsavedChanges, setUnsavedChanges] = useState<PreferenceChange[]>([])

  const {
    data: savedPreferences = defaultPreferences,
    isPending: isLoading,
    isError: hasLoadFailed,
  } = useQuery({
    queryKey,
    queryFn: () => (userId ? fetchPreferences(userId) : readGuestPreferences()),
    initialData: initialPreferences,
    staleTime: FRESH_MS,
    retry: LOAD_RETRIES,
  })

  useEffect(() => {
    if (hasLoadFailed)
      toast({ title: "Failed to load preferences", status: "error" })
  }, [hasLoadFailed])

  const { mutate: save } = useMutation({
    // One at a time, so the last choice is the one that stays saved.
    scope: { id: `user-preferences-${userId}` },
    mutationFn: async (change: PreferenceChange) =>
      userId ? savePreferences(userId, change) : saveGuestPreferences(change),
    onMutate: (change) => {
      setUnsavedChanges((changes) => [...changes, change])
    },
    onSuccess: async (preferences) => {
      // A load that started before this save may return older settings.
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData<UserPreferences>(queryKey, preferences)
    },
    onError: () =>
      toast({ title: "Failed to save preferences", status: "error" }),
    onSettled: (_data, _error, change) => {
      setUnsavedChanges((changes) =>
        changes.filter((unsaved) => unsaved !== change)
      )
    },
  })

  const setters = useMemo(
    () => ({
      setLayout: (layout: LayoutType) => {
        // Guests can go back to fullscreen but not choose the sidebar.
        if (userId || layout === "fullscreen") save({ layout })
      },
      setPromptSuggestions: (promptSuggestions: boolean) =>
        save({ promptSuggestions }),
      setShowToolInvocations: (showToolInvocations: boolean) =>
        save({ showToolInvocations }),
      setMemoryEnabled: (memoryEnabled: boolean) => save({ memoryEnabled }),
    }),
    [save, userId]
  )

  const store = useMemo(() => {
    const preferences = unsavedChanges.reduce<UserPreferences>(
      (current, change) => ({ ...current, ...change }),
      savedPreferences
    )
    return {
      preferences,
      isModelHidden: (modelId: string) =>
        preferences.hiddenModels.includes(modelId),
      isLoading,
      ...setters,
    }
  }, [isLoading, savedPreferences, setters, unsavedChanges])

  return (
    <PreferencesContext.Provider value={store}>
      {children}
    </PreferencesContext.Provider>
  )
}

export function useUserPreferences(): PreferenceStore {
  const store = use(PreferencesContext)
  if (!store)
    throw new Error(
      "useUserPreferences needs a UserPreferencesProvider above it"
    )
  return store
}
