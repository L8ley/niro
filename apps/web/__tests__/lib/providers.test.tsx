import { getEnabledModels, parseOpenRouterCatalog } from "@/lib/models/catalog"
import { PROVIDERS } from "@/lib/providers"
import { NIRO_MODELS } from "@niro/shared/models/config"
import { cleanup, render } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

// The icon package imports JSON in a way Node rejects, so any icon is a stand-in.
vi.mock("@lobehub/icons", () => {
  const Icon = Object.assign(() => <svg />, { Color: () => <svg /> })
  return new Proxy(
    {},
    {
      has: () => true,
      get: (_target, name) => (name === "then" ? undefined : Icon),
    }
  )
})

afterEach(cleanup)

const catalog = parseOpenRouterCatalog({
  data: NIRO_MODELS.map(({ id }) => ({
    id: id.slice("openrouter:".length),
    name: id,
    context_length: 1000,
    pricing: { prompt: "0", completion: "0" },
    architecture: { input_modalities: ["text"], output_modalities: ["text"] },
    supported_parameters: [],
  })),
})

it.each(getEnabledModels(catalog))("has a name and icon for $id", (model) => {
  const provider = PROVIDERS.find(({ id }) => id === model.baseProviderId)
  if (!provider) throw new Error(`No provider for ${model.baseProviderId}`)

  const { container } = render(<provider.icon aria-hidden="true" />)

  expect(provider.name).not.toBe("")
  expect(container.querySelector("svg")).toBeTruthy()
})

it("uses the names people see in model settings", () => {
  const names = Object.fromEntries(PROVIDERS.map(({ id, name }) => [id, name]))

  expect(names).toMatchObject({
    openai: "OpenAI",
    claude: "Claude",
    gemini: "Gemini",
    deepseek: "DeepSeek",
    xai: "xAI",
    perplexity: "Perplexity",
    "z-ai": "Z.ai",
    minimax: "MiniMax",
    moonshot: "Moonshot",
  })
})
