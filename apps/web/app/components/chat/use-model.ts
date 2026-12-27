import type { Chat } from "@/lib/chat-store/types"
import { MODEL_DEFAULT } from "@/lib/config"
import { useModelCatalog } from "@/lib/model-store/provider"
import type { UserProfile } from "@/lib/user/types"
import { useState } from "react"

type UseModelProps = {
  currentChat: Chat | null
  user: UserProfile | null
  updateChatModel: (chatId: string, model: string) => void
  chatId: string | null
}

type ModelChoice = {
  selectedModel: string
  handleModelChange: (model: string) => void
}

export function useModel({
  currentChat,
  user,
  updateChatModel,
  chatId,
}: UseModelProps): ModelChoice {
  const { models } = useModelCatalog()
  const [pickedModel, setPickedModel] = useState<string>()

  const usableModels = models
    .filter((model) => model.accessible)
    .map((model) => model.id)
  const preferredModels = [...(user?.favorite_models ?? []), MODEL_DEFAULT]
  const startingModel =
    preferredModels.find((id) => usableModels.includes(id)) ??
    usableModels[0] ??
    MODEL_DEFAULT

  const handleModelChange = (model: string) => {
    if (!chatId) setPickedModel(model)
    else if (user) updateChatModel(chatId, model)
  }

  return {
    selectedModel: currentChat?.model ?? pickedModel ?? startingModel,
    handleModelChange,
  }
}
