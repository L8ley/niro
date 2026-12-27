import { FREE_MODELS_IDS } from "@/lib/config"
import type { ModelConfig } from "@niro/shared/models/types"

/** The models the picker lists, in the order it shows them. */
export function filterAndSortModels(
  models: ModelConfig[],
  favoriteModels: string[],
  searchQuery: string,
  isModelHidden: (modelId: string) => boolean,
  selectedModelId?: string
): ModelConfig[] {
  const visibleModels = models.filter(({ id }) => !isModelHidden(id))
  const search = searchQuery.trim().toLowerCase()
  const hasFavorites = visibleModels.some(({ id }) =>
    favoriteModels.includes(id)
  )

  const isListed = ({ id, name }: ModelConfig): boolean => {
    if (search) return name.toLowerCase().includes(search)
    if (!hasFavorites) return true
    return favoriteModels.includes(id) || id === selectedModelId
  }

  const getFavoriteRank = ({ id }: ModelConfig): number =>
    favoriteModels.includes(id)
      ? favoriteModels.indexOf(id)
      : favoriteModels.length
  const getFreeRank = ({ id }: ModelConfig): number =>
    FREE_MODELS_IDS.includes(id) ? 0 : 1
  const getRecommendedRank = ({ recommended }: ModelConfig): number =>
    recommended ? 0 : 1

  return visibleModels
    .filter(isListed)
    .toSorted(
      (a, b) =>
        getFavoriteRank(a) - getFavoriteRank(b) ||
        getFreeRank(a) - getFreeRank(b) ||
        getRecommendedRank(a) - getRecommendedRank(b)
    )
}
