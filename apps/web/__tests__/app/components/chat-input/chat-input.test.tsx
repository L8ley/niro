import "@/__tests__/ui-sdk-setup"
import { ChatInput } from "@/app/components/chat-input/chat-input"
import { fireEvent, render, screen } from "@testing-library/react"
import type { ComponentProps } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  catalogStatus: "ready" as "loading" | "error" | "ready",
  models: [{ id: "available-model", tools: false }],
  refreshAll: vi.fn(),
}))

vi.mock("@/lib/model-store/provider", () => ({
  useModelCatalog: () => ({
    models: mocks.models,
    catalogStatus: mocks.catalogStatus,
    refreshAll: mocks.refreshAll,
  }),
}))
vi.mock("@/app/components/model-selector/base", () => ({
  ModelSelector: () => null,
}))
vi.mock("@/app/components/chat-input/button-file-upload", () => ({
  ButtonFileUpload: () => null,
}))
vi.mock("@/app/components/chat-input/button-tools", () => ({
  ButtonTools: () => null,
}))
vi.mock("@/app/components/chat-input/button-voice-input", () => ({
  ButtonVoiceInput: () => null,
}))

function renderChatInput(
  overrides: Partial<ComponentProps<typeof ChatInput>> = {}
) {
  const props = {
    value: "Hello",
    onValueChange: vi.fn(),
    onSend: vi.fn(),
    files: [],
    onFileUpload: vi.fn(),
    onFileRemove: vi.fn(),
    onSelectModel: vi.fn(),
    selectedModel: "available-model",
    isUserAuthenticated: true,
    stop: vi.fn(),
    status: "ready",
    setEnableSearch: vi.fn(),
    enableSearch: false,
    ...overrides,
  } satisfies ComponentProps<typeof ChatInput>
  const view = render(<ChatInput {...props} />)
  return { ...props, view }
}

// Testing Library drops the space between a button's highlighted and plain spans.
const withText = (text: string) => (_name: string, element: Element) =>
  element.textContent === text

beforeEach(() => {
  mocks.catalogStatus = "ready"
  mocks.models = [{ id: "available-model", tools: false }]
  mocks.refreshAll.mockReset()
  mocks.refreshAll.mockResolvedValue(undefined)
})

describe("chat input model availability", () => {
  it("preserves enabled search while metadata loads for a tool-capable model", () => {
    mocks.catalogStatus = "loading"
    mocks.models = []
    const { view, ...props } = renderChatInput({ enableSearch: true })

    mocks.catalogStatus = "ready"
    mocks.models = [{ id: "available-model", tools: true }]
    view.rerender(<ChatInput {...props} />)

    expect(props.setEnableSearch).not.toHaveBeenCalled()
  })

  it("explains how to recover from an unavailable selected model", () => {
    renderChatInput({ selectedModel: "retired-model" })

    expect(
      screen.getByText(
        "This model is no longer available. Choose another model."
      )
    ).toBeTruthy()
  })

  it("blocks click and keyboard submission for an unavailable model", () => {
    const { onSend } = renderChatInput({ selectedModel: "retired-model" })

    fireEvent.click(screen.getByRole("button", { name: "Send message" }))
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Message" }), {
      key: "Enter",
    })

    expect(onSend).not.toHaveBeenCalled()
  })

  it("allows keyboard submission with an available model", () => {
    const { onSend } = renderChatInput()

    fireEvent.keyDown(screen.getByRole("textbox", { name: "Message" }), {
      key: "Enter",
    })

    expect(onSend).toHaveBeenCalledOnce()
  })

  it("keeps Stop available while streaming even if the selected model disappeared", () => {
    const { onSend, stop } = renderChatInput({
      selectedModel: "retired-model",
      status: "streaming",
      isSubmitting: true,
    })

    fireEvent.click(screen.getByRole("button", { name: "Stop" }))

    expect(stop).toHaveBeenCalledOnce()
    expect(onSend).not.toHaveBeenCalled()
  })

  it("shows catalog loading separately from a retired model", () => {
    mocks.catalogStatus = "loading"
    const { onSend } = renderChatInput({ selectedModel: "unloaded-model" })

    expect(screen.getByText("Loading models...")).toBeTruthy()
    expect(
      screen.queryByText(
        "This model is no longer available. Choose another model."
      )
    ).toBeNull()
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Message" }), {
      key: "Enter",
    })
    expect(onSend).not.toHaveBeenCalled()
  })

  it("offers a retry after a catalog load error", () => {
    mocks.catalogStatus = "error"
    renderChatInput({ selectedModel: "unloaded-model" })

    expect(
      screen.getByText("Unable to load models. Please try again.")
    ).toBeTruthy()
    expect(
      screen.queryByText(
        "This model is no longer available. Choose another model."
      )
    ).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Retry models" }))
    expect(mocks.refreshAll).toHaveBeenCalledOnce()
  })
})

it("allows stopping while waiting for the first token and blocks another Enter", () => {
  const { onSend, stop } = renderChatInput({ status: "submitted" })
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Message" }), {
    key: "Enter",
  })
  expect(onSend).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole("button", { name: "Stop" }))
  expect(stop).toHaveBeenCalledOnce()
})

it("keeps the guest sign-in prompt out of the composer", () => {
  renderChatInput({ isUserAuthenticated: false, value: "" })
  expect(screen.queryByText(/sign in with google/i)).toBeNull()
  expect(screen.getByRole("textbox", { name: "Message" })).toBeTruthy()
})

it("fills an editable suggestion and returns to the topics", () => {
  const { view, ...props } = renderChatInput({
    hasSuggestions: true,
    value: "",
  })
  fireEvent.click(screen.getByRole("button", { name: "Code" }))
  const prompt = "Help me write a JavaScript palindrome checker"
  fireEvent.click(screen.getByRole("button", { name: withText(prompt) }))
  expect(props.onValueChange).toHaveBeenCalledWith(prompt)
  expect(props.onSend).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(
    screen.getByRole("textbox", { name: "Message" })
  )
  view.rerender(<ChatInput {...props} value={prompt} />)
  expect(screen.getByRole("button", { name: "Code" })).toBeTruthy()
  expect(screen.queryByRole("button", { name: withText(prompt) })).toBeNull()
})

it("keeps suggestions in place while typing and appends the example to the draft", () => {
  const { view, ...props } = renderChatInput({
    hasSuggestions: true,
    value: "",
  })
  const topic = screen.getByRole("button", { name: "Code" })
  view.rerender(<ChatInput {...props} value="Use" />)
  expect(screen.getByRole("button", { name: "Code" })).toBe(topic)

  fireEvent.click(topic)
  const prompt = "Help me write a JavaScript palindrome checker"
  const example = screen.getByRole("button", { name: withText(prompt) })
  const draft = "Use plain JavaScript."
  view.rerender(<ChatInput {...props} value={draft} />)
  expect(screen.getByRole("button", { name: withText(prompt) })).toBe(example)
  fireEvent.click(example)

  expect(props.onValueChange).toHaveBeenCalledWith(`${draft}\n\n${prompt}`)
  expect(props.onSend).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(
    screen.getByRole("textbox", { name: "Message" })
  )
})
