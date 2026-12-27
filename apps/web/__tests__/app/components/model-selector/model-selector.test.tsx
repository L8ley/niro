import { allFeatures } from "@/__tests__/features"
import "@/__tests__/ui-sdk-setup"
import { ModelSelector } from "@/app/components/model-selector/base"
import { ModelDetails } from "@/app/components/model-selector/model-details"
import { TanstackQueryProvider } from "@/lib/tanstack-query/tanstack-query-provider"
import type { ModelConfig } from "@niro/shared/models/types"
import {
  act,
  fireEvent,
  render as renderComponent,
  screen,
  waitFor,
} from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { useState } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  catalogStatus: "ready" as "loading" | "error" | "ready",
  refreshAll: vi.fn(),
  isBillingEnabled: true,
  isTaxAddedAtCheckout: false,
  favorites: new Array<string>(),
  params: new URLSearchParams(),
}))

const models: ModelConfig[] = [
  {
    id: "free",
    name: "Free model",
    provider: "OpenRouter",
    providerId: "openrouter",
    baseProviderId: "openrouter",
    accessible: true,
  },
  {
    id: "other",
    name: "Other model",
    provider: "OpenRouter",
    providerId: "openrouter",
    baseProviderId: "openrouter",
    accessible: true,
  },
  {
    id: "locked",
    name: "Locked model",
    provider: "OpenRouter",
    providerId: "openrouter",
    baseProviderId: "openrouter",
    accessible: false,
  },
]

vi.mock("@/app/components/layout/settings/apikeys/byok-section", () => ({
  ByokSection: () => null,
}))
vi.mock("@/lib/providers", () => ({ PROVIDERS: [] }))
vi.mock("@/lib/model-store/provider", () => ({
  useModelCatalog: () => ({
    models,
    favoriteModels: mocks.favorites,
    catalogStatus: mocks.catalogStatus,
    refreshAll: mocks.refreshAll,
  }),
}))
vi.mock("@/lib/user-preference-store/provider", () => ({
  useUserPreferences: () => ({ isModelHidden: () => false }),
}))
vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({
    user: null,
    features: allFeatures,
    isBillingEnabled: mocks.isBillingEnabled,
    isTaxAddedAtCheckout: mocks.isTaxAddedAtCheckout,
  }),
}))
vi.mock("next/navigation", () => ({
  usePathname: () => "/c/example",
  useSearchParams: () => mocks.params,
  useRouter: () => ({ push: vi.fn() }),
}))

const agent = createAgent()

function render(element: React.ReactElement) {
  return renderComponent(element, { wrapper: TanstackQueryProvider })
}

function ModelPicker() {
  const [model, setModel] = useState("free")
  return (
    <>
      <ModelSelector selectedModelId={model} setSelectedModelId={setModel} />
      <output aria-label="Selected model">{model}</output>
    </>
  )
}

beforeEach(() => {
  mocks.params = new URLSearchParams()
  mocks.favorites = []
  mocks.catalogStatus = "ready"
  mocks.refreshAll.mockReset()
  mocks.refreshAll.mockResolvedValue(undefined)
  mocks.isBillingEnabled = true
  mocks.isTaxAddedAtCheckout = false
})

describe("model selector", () => {
  it.each(["loading", "error"] as const)(
    "shows catalog %s in Manage models",
    async (status) => {
      mocks.catalogStatus = status
      render(<ModelPicker />)
      fireEvent.click(screen.getByRole("combobox", { name: "Select model" }))
      fireEvent.click(
        await screen.findByRole("button", { name: "Manage models" })
      )
      if (status === "loading") {
        expect(
          await screen.findByRole("status", { name: "Model catalog" })
        ).toHaveProperty("textContent", "Loading models…")
      } else {
        expect(await screen.findByRole("alert")).toHaveProperty(
          "textContent",
          "Couldn't load models."
        )
        fireEvent.click(screen.getByRole("button", { name: "Try again" }))
        expect(mocks.refreshAll).toHaveBeenCalledOnce()
      }
      expect(screen.queryByText("No favorite models yet")).toBeNull()
    }
  )

  it("labels an unloaded catalog as loading", () => {
    mocks.catalogStatus = "loading"
    render(
      <ModelSelector
        selectedModelId="unloaded-model"
        setSelectedModelId={vi.fn()}
      />
    )

    expect(
      screen.getByRole("combobox", { name: "Select model" }).textContent
    ).toContain("Loading models...")
  })

  it("labels catalog errors separately from a retired selection", () => {
    mocks.catalogStatus = "error"
    render(
      <ModelSelector
        selectedModelId="unloaded-model"
        setSelectedModelId={vi.fn()}
      />
    )

    expect(
      screen.getByRole("combobox", { name: "Select model" }).textContent
    ).toContain("Models unavailable")
  })

  it("labels a missing selected model without silently choosing a replacement", () => {
    const onSelectModel = vi.fn()
    render(
      <ModelSelector
        selectedModelId="retired-model"
        setSelectedModelId={onSelectModel}
      />
    )

    expect(
      screen.getByRole("combobox", { name: "Select model" }).textContent
    ).toContain("Model unavailable")
    expect(onSelectModel).not.toHaveBeenCalled()
  })

  it("opens model settings without changing the selected model", async () => {
    render(<ModelPicker />)
    fireEvent.click(screen.getByRole("combobox", { name: "Select model" }))
    fireEvent.click(
      await screen.findByRole("button", { name: "Manage models" })
    )
    expect(await screen.findByRole("dialog", { name: "Settings" })).toBeTruthy()
    const modelsTab = screen.getByRole("tab", {
      name: "Models",
      selected: true,
    })
    await waitFor(() => expect(document.activeElement).toBe(modelsTab))
    expect(screen.queryByRole("listbox")).toBeNull()
    expect(screen.getByLabelText("Selected model").textContent).toBe("free")
    fireEvent.keyDown(modelsTab, { key: "Escape" })
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("combobox", { name: "Select model" })
      )
    )
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("shows recovery guidance for an empty search", async () => {
    render(<ModelPicker />)
    fireEvent.click(screen.getByRole("combobox", { name: "Select model" }))
    const input = await screen.findByRole("combobox", { name: "Search models" })
    fireEvent.input(input, { target: { value: "No matching model" } })
    expect(
      await screen.findByText(
        "Try a different name or manage your models below."
      )
    ).toBeTruthy()
    expect(screen.queryAllByRole("option")).toHaveLength(0)
    expect(
      screen.queryByRole("link", { name: "Request a new model" })
    ).toBeNull()
    expect(screen.getByRole("button", { name: "Manage models" })).toBeTruthy()
  })

  it("keeps the current selection when the keyboard highlights another model", async () => {
    render(<ModelPicker />)
    fireEvent.click(screen.getByRole("combobox", { name: "Select model" }))
    const input = await screen.findByRole("combobox", { name: "Search models" })
    fireEvent.keyDown(input, { key: "ArrowDown" })
    expect(
      await screen.findByRole("heading", { name: "Other model" })
    ).toBeTruthy()
    expect(
      screen.getByRole("option", { name: "Free model", selected: true })
    ).toBeTruthy()
    expect(
      screen.getByRole("option", { name: "Other model", selected: false })
    ).toBeTruthy()
    expect(screen.getByLabelText("Selected model").textContent).toBe("free")
  })

  it("searches model names and selects a result with the keyboard", async () => {
    mocks.favorites = ["free"]
    render(<ModelPicker />)
    fireEvent.click(screen.getByRole("combobox", { name: "Select model" }))
    const input = await screen.findByRole("combobox", { name: "Search models" })
    fireEvent.input(input, { target: { value: "Other" } })
    await waitFor(() =>
      expect(screen.queryByRole("option", { name: "Free model" })).toBeNull()
    )
    fireEvent.keyDown(input, { key: "ArrowDown" })
    fireEvent.keyDown(input, { key: "Enter" })
    await waitFor(() =>
      expect(screen.getByLabelText("Selected model").textContent).toBe("other")
    )
    expect(mocks.favorites).toEqual(["free"])
    expect(screen.queryByRole("listbox")).toBeNull()
    fireEvent.click(screen.getByRole("combobox", { name: "Select model" }))
    expect(
      (
        await screen.findByRole<HTMLInputElement>("combobox", {
          name: "Search models",
        })
      ).value
    ).toBe("")
    expect(screen.getByRole("option", { name: "Free model" })).toBeTruthy()
  })

  it("hides model details when search removes the highlighted model", async () => {
    render(<ModelPicker />)
    fireEvent.click(screen.getByRole("combobox", { name: "Select model" }))
    const input = await screen.findByRole("combobox", { name: "Search models" })
    expect(
      await screen.findByRole("heading", { name: "Free model" })
    ).toBeTruthy()
    fireEvent.input(input, { target: { value: "Other" } })
    await waitFor(() =>
      expect(screen.queryByRole("option", { name: "Free model" })).toBeNull()
    )
    expect(screen.queryByRole("heading", { name: "Free model" })).toBeNull()
    fireEvent.keyDown(input, { key: "ArrowDown" })
    expect(
      await screen.findByRole("heading", { name: "Other model" })
    ).toBeTruthy()
  })

  it("offers only an API key for a locked model when payments aren't set up", async () => {
    mocks.isBillingEnabled = false
    render(<ModelPicker />)
    fireEvent.click(screen.getByRole("combobox", { name: "Select model" }))
    fireEvent.click(
      await screen.findByRole("option", { name: "Locked model Locked" })
    )
    expect(
      await screen.findByRole("dialog", { name: "Use Locked model" })
    ).toBeTruthy()
    expect(
      screen.queryByRole("link", { name: "Upgrade to Premium" })
    ).toBeNull()
    expect(screen.queryByText(/\/month/)).toBeNull()
    expect(screen.getByRole("button", { name: "Add API key" })).toBeTruthy()
  })

  it.each([
    {
      isTaxAddedAtCheckout: true,
      offer:
        "$15/month plus tax, or your own OpenRouter key. Daily limits apply.",
    },
    {
      isTaxAddedAtCheckout: false,
      offer: "$15/month or your own OpenRouter key. Daily limits apply.",
    },
  ])(
    "prices a locked model when isTaxAddedAtCheckout=$isTaxAddedAtCheckout",
    async ({ isTaxAddedAtCheckout, offer }) => {
      mocks.isTaxAddedAtCheckout = isTaxAddedAtCheckout
      render(<ModelPicker />)
      fireEvent.click(screen.getByRole("combobox", { name: "Select model" }))
      fireEvent.click(
        await screen.findByRole("option", { name: "Locked model Locked" })
      )
      expect(await screen.findByText(offer)).toBeTruthy()
    }
  )

  it("opens the access dialog without selecting a locked model", async () => {
    render(<ModelPicker />)
    fireEvent.click(screen.getByRole("combobox", { name: "Select model" }))
    const free = await screen.findByRole("option", { name: "Free model" })
    expect(free.textContent).toBe("Free model")
    fireEvent.click(
      await screen.findByRole("option", { name: "Locked model Locked" })
    )
    expect(
      await screen.findByRole("dialog", { name: "Use Locked model" })
    ).toBeTruthy()
    expect(
      screen
        .getByRole("link", { name: "Upgrade to Premium" })
        .getAttribute("href")
    ).toContain("requestedModel=locked")
    expect(screen.getByRole("button", { name: "Use Free model" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Add API key" })).toBeTruthy()
    expect(screen.queryByText(/each day includes/i)).toBeNull()
    expect(screen.getByLabelText("Selected model").textContent).toBe("free")
  })

  it("offers an unlocked model on return and waits for explicit selection", async () => {
    mocks.params.set("requestedModel", "other")
    render(<ModelPicker />)
    expect(screen.getByLabelText("Selected model").textContent).toBe("free")
    fireEvent.click(
      await screen.findByRole("button", { name: "Use Other model" })
    )
    expect(screen.getByLabelText("Selected model").textContent).toBe("other")
  })

  it("lets an agent choose an available model through the same callback", async () => {
    render(<ModelPicker />)
    const picker = agent
      .snapshot()
      .find(
        (entry) =>
          !entry.offPage &&
          entry.component === "select" &&
          entry.label === "Select model"
      )
    expect(picker).toBeDefined()
    if (!picker)
      throw new Error("Model selector is missing from the agent snapshot")
    await act(async () => {
      const result = await agent.act({
        steps: [{ ref: picker.ref, action: "setOpen", args: [true] }],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })
    const result = await agent.query({
      within: picker.ref,
      text: "Other model",
    })
    expect(Array.isArray(result)).toBe(true)
    await act(async () => {
      const changed = await agent.act({
        steps: [{ ref: picker.ref, action: "setValue", args: ["Other model"] }],
      })
      expect(changed.ok, changed.error?.message).toBe(true)
    })
    expect(screen.getByLabelText("Selected model").textContent).toBe("other")
  })
})

describe("model details", () => {
  it("shows missing metadata as unavailable and omits missing links", () => {
    render(<ModelDetails model={models[0]} />)
    expect(screen.getAllByText("Not listed")).toHaveLength(3)
    expect(screen.queryByText("$0.00")).toBeNull()
    expect(screen.queryAllByRole("link")).toHaveLength(0)
  })

  it("formats context and prices without rounding subcent prices to zero", () => {
    render(
      <ModelDetails
        model={{
          ...models[0],
          contextWindow: 1048576,
          inputCost: 0,
          outputCost: 0.0004,
        }}
      />
    )
    expect(screen.getByText("1,048,576 tokens")).toBeTruthy()
    expect(screen.getByText("$0.00")).toBeTruthy()
    expect(screen.getByText("$0.0004")).toBeTruthy()
  })

  it("links to the supplied documentation and model page", () => {
    render(
      <ModelDetails
        model={{
          ...models[0],
          apiDocs: "https://example.com/docs",
          modelPage: "https://example.com/model",
        }}
      />
    )
    const documentation = screen.getByRole<HTMLAnchorElement>("link", {
      name: /API docs/i,
    })
    const modelPage = screen.getByRole<HTMLAnchorElement>("link", {
      name: /Model page/i,
    })
    expect(documentation.href.split("?")[0]).toBe("https://example.com/docs")
    expect(modelPage.href.split("?")[0]).toBe("https://example.com/model")
    for (const link of [documentation, modelPage]) {
      expect(link.target).toBe("_blank")
      expect(link.rel).toContain("noopener")
    }
  })
})
