import type { Attachment } from "./uploads"

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

// Generated from supabase/migrations with `supabase gen types typescript`.
// The message columns `role` and `experimental_attachments` are narrowed by hand.
type MessageRole = "system" | "user" | "assistant" | "data"

export type Database = {
  public: {
    Tables: {
      chat_attachments: {
        Row: {
          accepts_file: boolean
          chat_id: string
          created_at: string | null
          file_name: string | null
          file_size: number | null
          file_type: string | null
          file_url: string
          id: string
          user_id: string
        }
        Insert: {
          accepts_file?: boolean
          chat_id: string
          created_at?: string | null
          file_name?: string | null
          file_size?: number | null
          file_type?: string | null
          file_url: string
          id?: string
          user_id: string
        }
        Update: {
          accepts_file?: boolean
          chat_id?: string
          created_at?: string | null
          file_name?: string | null
          file_size?: number | null
          file_type?: string | null
          file_url?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_chat"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_user"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      chats: {
        Row: {
          composio_session_id: string | null
          created_at: string | null
          id: string
          model: string | null
          project_id: string | null
          public: boolean
          title: string | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          composio_session_id?: string | null
          created_at?: string | null
          id?: string
          model?: string | null
          project_id?: string | null
          public?: boolean
          title?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          composio_session_id?: string | null
          created_at?: string | null
          id?: string
          model?: string | null
          project_id?: string | null
          public?: boolean
          title?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chats_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chats_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          created_at: string | null
          id: string
          message: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          message: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          message?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          chat_id: string
          content: string | null
          created_at: string | null
          experimental_attachments: Attachment[] | null
          id: number
          message_group_id: string | null
          message_id: string
          model: string | null
          parts: Json | null
          role: MessageRole
          seq: number
          user_id: string | null
        }
        Insert: {
          chat_id: string
          content?: string | null
          created_at?: string | null
          experimental_attachments?: Attachment[] | null
          id?: number
          message_group_id?: string | null
          message_id: string
          model?: string | null
          parts?: Json | null
          role: MessageRole
          seq: number
          user_id?: string | null
        }
        Update: {
          chat_id?: string
          content?: string | null
          created_at?: string | null
          experimental_attachments?: Attachment[] | null
          id?: number
          message_group_id?: string | null
          message_id?: string
          model?: string | null
          parts?: Json | null
          role?: MessageRole
          seq?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      project_files: {
        Row: {
          content: string
          created_at: string
          id: string
          media_type: string
          name: string
          project_id: string
          size_bytes: number
          slot: number
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          media_type: string
          name: string
          project_id: string
          size_bytes?: number
          slot: number
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          media_type?: string
          name?: string
          project_id?: string
          size_bytes?: number
          slot?: number
        }
        Relationships: [
          {
            foreignKeyName: "project_files_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          created_at: string | null
          id: string
          instructions: string
          name: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          instructions?: string
          name: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          instructions?: string
          name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_keys: {
        Row: {
          created_at: string | null
          encrypted_key: string
          iv: string
          provider: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          encrypted_key: string
          iv: string
          provider: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          encrypted_key?: string
          iv?: string
          provider?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_keys_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          created_at: string | null
          hidden_models: string[] | null
          layout: string | null
          memory_enabled: boolean | null
          prompt_suggestions: boolean | null
          show_conversation_previews: boolean | null
          show_tool_invocations: boolean | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          hidden_models?: string[] | null
          layout?: string | null
          memory_enabled?: boolean | null
          prompt_suggestions?: boolean | null
          show_conversation_previews?: boolean | null
          show_tool_invocations?: boolean | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          hidden_models?: string[] | null
          layout?: string | null
          memory_enabled?: boolean | null
          prompt_suggestions?: boolean | null
          show_conversation_previews?: boolean | null
          show_tool_invocations?: boolean | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          created_at: string | null
          daily_image_count: number | null
          daily_image_reset: string | null
          daily_message_count: number | null
          daily_pro_message_count: number | null
          daily_pro_reset: string | null
          daily_reset: string | null
          daily_upload_count: number
          daily_upload_reset: string | null
          daily_voice_count: number
          daily_voice_reset: string | null
          display_name: string | null
          email: string
          favorite_models: string[] | null
          id: string
          last_active_at: string | null
          message_count: number | null
          premium: boolean
          profile_image: string | null
          stripe_customer_id: string | null
          stripe_sync_version: number
        }
        Insert: {
          created_at?: string | null
          daily_image_count?: number | null
          daily_image_reset?: string | null
          daily_message_count?: number | null
          daily_pro_message_count?: number | null
          daily_pro_reset?: string | null
          daily_reset?: string | null
          daily_upload_count?: number
          daily_upload_reset?: string | null
          daily_voice_count?: number
          daily_voice_reset?: string | null
          display_name?: string | null
          email: string
          favorite_models?: string[] | null
          id: string
          last_active_at?: string | null
          message_count?: number | null
          premium?: boolean
          profile_image?: string | null
          stripe_customer_id?: string | null
          stripe_sync_version?: number
        }
        Update: {
          created_at?: string | null
          daily_image_count?: number | null
          daily_image_reset?: string | null
          daily_message_count?: number | null
          daily_pro_message_count?: number | null
          daily_pro_reset?: string | null
          daily_reset?: string | null
          daily_upload_count?: number
          daily_upload_reset?: string | null
          daily_voice_count?: number
          daily_voice_reset?: string | null
          display_name?: string | null
          email?: string
          favorite_models?: string[] | null
          id?: string
          last_active_at?: string | null
          message_count?: number | null
          premium?: boolean
          profile_image?: string | null
          stripe_customer_id?: string | null
          stripe_sync_version?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accepts_chat_file: { Args: { p_name: string }; Returns: boolean }
      consume_daily_usage: {
        Args: {
          p_kind: string
          p_limit: number
          p_premium_limit: number
          p_user_id: string
        }
        Returns: string
      }
      release_daily_usage: {
        Args: { p_claimed_at: string; p_kind: string; p_user_id: string }
        Returns: undefined
      }
      save_chat_messages: {
        Args: { p_chat_id: string; p_messages: Json }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type PublicTables = Database["public"]["Tables"]

export type Tables<Name extends keyof PublicTables> = PublicTables[Name]["Row"]

export type TablesInsert<Name extends keyof PublicTables> =
  PublicTables[Name]["Insert"]

export type TablesUpdate<Name extends keyof PublicTables> =
  PublicTables[Name]["Update"]
