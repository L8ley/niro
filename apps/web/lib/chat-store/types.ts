import type { Tables } from "@niro/shared/database.types"

export type Chat = Tables<"chats"> & { hasMessages?: boolean }
export type Message = Tables<"messages">
