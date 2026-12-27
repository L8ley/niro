import "@/__tests__/ui-sdk-setup"
import { ModelsSettings } from "@/app/components/layout/settings/models/models-settings"
import type { ModelConfig } from "@niro/shared/models/types"
import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, expect, it, vi } from "vitest"

const settings = vi.hoisted(() => ({
  favoriteModels: new Array<string>(),
  hiddenModels: new Array<string>(),
  updateFavoriteModels: vi.fn(),
}))

const models = [
  { id: "sonnet", name: "Claude Sonnet", icon: "claude" },
  { id: "gpt", name: "GPT", icon: "openai" },
  { id: "haiku", name: "Claude Haiku", icon: "claude" },
  { id: "opus", name: "Claude Opus", icon: "claude" },
  { id: "mystery", name: "Mystery", icon: "new-lab" },
].map(
  (model): ModelConfig => ({
    ...model,
    provider: "OpenRouter",
    providerId: "openrouter",
    baseProviderId: model.icon,
  })
)

vi.mock("@/lib/providers", () => ({
  PROVIDERS: [
    { id: "claude", name: "Claude", icon: () => null },
    { id: "openai", name: "OpenAI", icon: () => null },
  ],
}))
vi.mock("@/lib/model-store/provider", () => ({
  useModelCatalog: () => ({
    models,
    catalogStatus: "ready",
    favoriteModels: settings.favoriteModels,
    refreshAll: vi.fn(),
  }),
}))
vi.mock("@/lib/user-preference-store/provider", () => ({
  useUserPreferences: () => ({
    isModelHidden: (id: string) => settings.hiddenModels.includes(id),
  }),
}))
vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ updateFavoriteModels: settings.updateFavoriteModels }),
}))

beforeEach(() => {
  settings.favoriteModels = ["gpt"]
  settings.hiddenModels = []
  settings.updateFavoriteModels.mockReset()
})

const addButtons = () => screen.queryAllByTitle("Add to favorites")

it("groups the remaining models by maker and leaves hidden ones out", () => {
  settings.hiddenModels = ["opus"]
  render(<ModelsSettings />)
  expect(screen.getByText("Your favorites (1)")).toBeTruthy()
  expect(screen.getByRole("heading", { name: "Claude" })).toBeTruthy()
  expect(screen.getByRole("heading", { name: "new-lab" })).toBeTruthy()
  expect(screen.queryByRole("heading", { name: "OpenAI" })).toBeNull()
  expect(screen.getByText("Claude Sonnet")).toBeTruthy()
  expect(screen.getByText("Claude Haiku")).toBeTruthy()
  expect(screen.queryByText("Claude Opus")).toBeNull()
  expect(addButtons()).toHaveLength(3)
})

it("searches the models that can be added by name", () => {
  render(<ModelsSettings />)
  const search = screen.getByPlaceholderText("Search models…")
  fireEvent.input(search, { target: { value: "HAIKU" } })
  expect(addButtons()).toHaveLength(1)
  expect(screen.getByText("Claude Haiku")).toBeTruthy()

  fireEvent.input(search, { target: { value: "no such model" } })
  expect(addButtons()).toHaveLength(0)
  expect(screen.getByText(/no such model/)).toBeTruthy()
  expect(screen.getByText("GPT")).toBeTruthy()

  fireEvent.input(search, { target: { value: "" } })
  expect(addButtons()).toHaveLength(4)
})

it("does not let someone remove their last visible favorite", () => {
  settings.favoriteModels = ["gpt", "opus", "no-longer-offered"]
  settings.hiddenModels = ["opus"]
  render(<ModelsSettings />)
  expect(screen.getByText("Your favorites (1)")).toBeTruthy()
  const otherButtons = screen
    .getAllByRole("button")
    .filter((button) => !addButtons().includes(button))
  expect(otherButtons.length).toBeGreaterThan(0)
  for (const button of otherButtons) fireEvent.click(button)
  expect(settings.updateFavoriteModels).not.toHaveBeenCalled()
})

it("ignores spaces around the search text", () => {
  render(<ModelsSettings />)
  const search = screen.getByRole("textbox", { name: "Search models" })
  fireEvent.input(search, { target: { value: "  haiku " } })
  expect(addButtons()).toHaveLength(1)
  expect(screen.getByText("(1 model)")).toBeTruthy()

  fireEvent.input(search, { target: { value: "   " } })
  expect(addButtons()).toHaveLength(4)
  expect(screen.getByText("(3 models)")).toBeTruthy()
})

it("orders makers by their first model that can still be added", () => {
  settings.favoriteModels = ["sonnet"]
  render(<ModelsSettings />)
  const makers = ["OpenAI", "Claude", "new-lab"]
  expect(
    screen
      .getAllByRole("heading", { level: 4 })
      .map((heading) => heading.textContent)
      .filter((name) => name !== null && makers.includes(name))
  ).toEqual(makers)
})
