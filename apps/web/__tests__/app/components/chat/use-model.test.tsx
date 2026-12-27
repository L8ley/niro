import { useModel } from "@/app/components/chat/use-model"
import type { Chat } from "@/lib/chat-store/types"
import type { UserProfile } from "@/lib/user/types"
import { MODEL_DEFAULT } from "@niro/shared/models/config"
import type { ModelConfig } from "@niro/shared/models/types"
import { act, renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ models: [] as ModelConfig[] }))

vi.mock("@/lib/model-store/provider", () => ({
  useModelCatalog: () => ({ models: mocks.models }),
}))

function createModel(id: string, accessible = true): ModelConfig {
  return {
    id,
    name: id,
    provider: "OpenRouter",
    providerId: "openrouter",
    baseProviderId: "openrouter",
    accessible,
  }
}

function createUser(favoriteModels: string[]): UserProfile {
  return {
    id: "user-1",
    email: "user@example.com",
    display_name: "User",
    profile_image: "",
    favorite_models: favoriteModels,
    created_at: null,
    daily_message_count: null,
    daily_reset: null,
    daily_upload_count: 0,
    daily_upload_reset: null,
    daily_voice_count: 0,
    daily_voice_reset: null,
    message_count: null,
    premium: false,
    last_active_at: null,
    daily_pro_message_count: null,
    daily_pro_reset: null,
    daily_image_count: null,
    daily_image_reset: null,
    stripe_customer_id: null,
    stripe_sync_version: 0,
  }
}

function createChat(model: string): Chat {
  return {
    id: "chat-1",
    model,
    user_id: "user-1",
    title: "Existing chat",
    created_at: null,
    updated_at: null,
    composio_session_id: null,
    project_id: null,
    public: false,
  }
}

beforeEach(() => {
  mocks.models = [createModel(MODEL_DEFAULT), createModel("available-favorite")]
})

describe("chat model selection", () => {
  it("skips retired favorites when selecting a model for a new chat", () => {
    const { result } = renderHook(() =>
      useModel({
        updateChatModel: vi.fn(),
        currentChat: null,
        user: createUser(["retired-model", "available-favorite"]),
        chatId: null,
      })
    )

    expect(result.current.selectedModel).toBe("available-favorite")
  })

  it("skips favorites that the user cannot access", () => {
    mocks.models.push(createModel("locked-favorite", false))
    const { result } = renderHook(() =>
      useModel({
        updateChatModel: vi.fn(),
        currentChat: null,
        user: createUser(["locked-favorite"]),
        chatId: null,
      })
    )

    expect(result.current.selectedModel).toBe(MODEL_DEFAULT)
  })

  it("uses the first accessible model when the default is unavailable", () => {
    mocks.models = [createModel("locked", false), createModel("available")]
    const { result } = renderHook(() =>
      useModel({
        updateChatModel: vi.fn(),
        currentChat: null,
        user: createUser(["retired-model"]),
        chatId: null,
      })
    )

    expect(result.current.selectedModel).toBe("available")
  })

  it("keeps an existing chat's model even when it is no longer available", () => {
    const { result } = renderHook(() =>
      useModel({
        updateChatModel: vi.fn(),
        currentChat: createChat("retired-model"),
        user: createUser(["available-favorite"]),
        chatId: "chat-1",
      })
    )

    expect(result.current.selectedModel).toBe("retired-model")
  })

  it("follows the persisted chat model after a temporary choice", () => {
    const { result, rerender } = renderHook(
      (chat: Chat | null) =>
        useModel({
          updateChatModel: vi.fn(),
          currentChat: chat,
          user: createUser([]),
          chatId: chat?.id ?? null,
        }),
      { initialProps: null as Chat | null }
    )
    act(() => {
      result.current.handleModelChange("available-favorite")
    })
    rerender(createChat(MODEL_DEFAULT))
    expect(result.current.selectedModel).toBe(MODEL_DEFAULT)
  })

  it("preserves a user's temporary selection for a new chat", async () => {
    const { result } = renderHook(() =>
      useModel({
        updateChatModel: vi.fn(),
        currentChat: null,
        user: createUser([]),
        chatId: null,
      })
    )

    await act(() => result.current.handleModelChange("available-favorite"))

    expect(result.current.selectedModel).toBe("available-favorite")
  })
})
