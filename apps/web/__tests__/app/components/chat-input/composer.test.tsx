import { allFeatures } from "@/__tests__/features"
import "@/__tests__/ui-sdk-setup"
import { act, fireEvent, screen, waitFor } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { JSDOM } from "jsdom"
import { describe, expect, it, vi } from "vitest"
import { messageBox, renderComposer } from "./render-composer"

vi.mock("@/lib/model-store/provider", () => ({
  useModelCatalog: () => ({
    models: [
      { id: "text-model", tools: false },
      { id: "tool-model", tools: true },
      { id: "locked-model", tools: false, accessible: false },
    ],
    catalogStatus: "ready",
    refreshAll: vi.fn(),
  }),
}))
vi.mock("@/app/components/model-selector/base", () => ({
  ModelSelector: () => null,
}))
vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ user: { id: "test-user" }, features: allFeatures }),
}))

const agent = createAgent()
const selectedModel = "text-model"

describe("typing and sending", () => {
  it("starts focused and keeps the draft in step with typing", () => {
    const { onSend } = renderComposer({ selectedModel })
    expect(document.activeElement).toBe(messageBox())

    fireEvent.input(messageBox(), { target: { value: "Explain this code" } })

    expect(messageBox().value).toBe("Explain this code")
    fireEvent.click(screen.getByRole("button", { name: "Send message" }))
    expect(onSend).toHaveBeenCalledExactlyOnceWith("Explain this code")
  })

  it("sends once on Enter and leaves Shift+Enter for a new line", () => {
    const { onSend } = renderComposer({ selectedModel, value: "First line" })

    expect(
      fireEvent.keyDown(messageBox(), { key: "Enter", shiftKey: true })
    ).toBe(true)
    expect(onSend).not.toHaveBeenCalled()

    fireEvent.input(messageBox(), {
      target: { value: "First line\nSecond line" },
    })
    expect(fireEvent.keyDown(messageBox(), { key: "Enter" })).toBe(false)
    fireEvent.keyUp(messageBox(), { key: "Enter" })
    expect(onSend).toHaveBeenCalledExactlyOnceWith("First line\nSecond line")
  })

  it("does not send on Enter while an input method is composing", () => {
    const { onSend } = renderComposer({ selectedModel, value: "にほん" })

    fireEvent.compositionStart(messageBox())
    fireEvent.keyDown(messageBox(), {
      key: "Enter",
      isComposing: true,
      keyCode: 229,
    })
    fireEvent.compositionEnd(messageBox())

    expect(onSend).not.toHaveBeenCalled()
  })

  it("does not send a blank message", () => {
    const { onSend } = renderComposer({ selectedModel, value: "  \n " })

    fireEvent.keyDown(messageBox(), { key: "Enter" })
    fireEvent.click(screen.getByRole("button", { name: "Send message" }))

    expect(onSend).not.toHaveBeenCalled()
  })

  it("lets an agent fill the draft that Enter sends", async () => {
    const { onSend } = renderComposer({ selectedModel })

    await act(async () => {
      const result = await agent.act({
        steps: [
          {
            ref: "Message",
            action: "setValue",
            args: ["Summarize the conversation"],
          },
        ],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })

    expect(messageBox().value).toBe("Summarize the conversation")
    fireEvent.keyDown(messageBox(), { key: "Enter" })
    expect(onSend).toHaveBeenCalledExactlyOnceWith("Summarize the conversation")
  })

  it("holds new messages until a failed one is dealt with", () => {
    const turn = { id: "failed", text: "Earlier message", attachments: [] }
    const onRetry = vi.fn()
    const { onSend, update } = renderComposer({
      selectedModel,
      value: "Next message",
      recovery: {
        failure: { message: "Connection lost", turn },
        onRetry,
        onDiscard: vi.fn(),
      },
    })

    fireEvent.keyDown(messageBox(), { key: "Enter" })
    fireEvent.click(screen.getByRole("button", { name: "Send message" }))
    expect(onSend).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(onRetry).toHaveBeenCalledExactlyOnceWith(turn)

    update({ recovery: undefined })
    fireEvent.keyDown(messageBox(), { key: "Enter" })
    expect(onSend).toHaveBeenCalledExactlyOnceWith("Next message")
  })
})

it("adds each quote below the draft and returns focus to the message box", async () => {
  const { update } = renderComposer({ selectedModel, value: "About this:" })
  act(() => messageBox().blur())

  update({ quotedText: { text: "First\nSecond", messageId: "reply" } })

  expect(messageBox().value).toBe("About this:\n\n> First\n> Second\n\n")
  await waitFor(() => expect(document.activeElement).toBe(messageBox()))

  fireEvent.input(messageBox(), { target: { value: "" } })
  update({ quotedText: { text: "First\nSecond", messageId: "reply" } })
  expect(messageBox().value).toBe("> First\n> Second\n\n")
})

it("inserts a quote once, even when the draft underneath changes", () => {
  const quotedText = { text: "Quoted", messageId: "reply" }
  const { update } = renderComposer({ selectedModel })
  update({ quotedText })
  expect(messageBox().value).toBe("> Quoted\n\n")

  const onValueChange = vi.fn()
  update({ quotedText, value: "Draft of another chat", onValueChange })

  expect(onValueChange).not.toHaveBeenCalled()
  expect(messageBox().value).toBe("Draft of another chat")
})

describe("selected model", () => {
  it("offers tools only when the model can use them and turns search off otherwise", ({
    onTestFinished,
  }) => {
    const browser = new JSDOM("", { url: "http://localhost" }).window
    vi.stubGlobal("localStorage", browser.localStorage)
    onTestFinished(() => {
      vi.unstubAllGlobals()
      browser.close()
    })
    const { setEnableSearch, update } = renderComposer({
      selectedModel: "tool-model",
      enableSearch: true,
    })
    expect(screen.getByRole("button", { name: "Tools" })).toBeTruthy()
    expect(setEnableSearch).not.toHaveBeenCalled()

    update({ selectedModel })
    expect(screen.queryByRole("button", { name: "Tools" })).toBeNull()
    expect(setEnableSearch).toHaveBeenCalledWith(false)
  })

  it("explains that a locked model needs Premium or a key and blocks sending", () => {
    const { onSend } = renderComposer({
      selectedModel: "locked-model",
      value: "Hello",
    })

    expect(
      screen.getByText(
        "This model requires Premium or an OpenRouter key. Choose another model."
      )
    ).toBeTruthy()
    fireEvent.keyDown(messageBox(), { key: "Enter" })
    expect(onSend).not.toHaveBeenCalled()
  })
})

it("goes back to the suggestion topics without changing the draft", () => {
  renderComposer({ selectedModel, hasSuggestions: true, value: "My draft" })

  fireEvent.click(screen.getByRole("button", { name: "Design" }))
  expect(
    screen.getByText(
      (_text, element) =>
        element?.tagName === "BUTTON" &&
        element.textContent === "Design a clean dashboard layout"
    )
  ).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Code" })).toBeNull()

  fireEvent.click(screen.getByRole("button", { name: "All topics" }))
  expect(screen.getByRole("button", { name: "Code" })).toBeTruthy()
  expect(messageBox().value).toBe("My draft")
})
