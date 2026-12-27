import {
  getFileAttachments,
  getReasoningFromParts,
  getTextFromParts,
  hasRenderableAssistantOutput,
  isSourcePart,
} from "@/lib/message-utils"
import type { UIMessage } from "ai"
import { describe, expect, it } from "vitest"

function createMessage(parts: UIMessage["parts"]): UIMessage {
  return { id: "msg-1", role: "assistant", parts }
}

const textPart = { type: "text" as const, text: "Hello world" }
const textPart2 = { type: "text" as const, text: "Second paragraph" }
const filePart = {
  type: "file" as const,
  url: "https://example.com/image.png",
  mediaType: "image/png",
  filename: "image.png",
}
const filePartNoName = {
  type: "file" as const,
  url: "https://example.com/uploads/document.pdf",
  mediaType: "application/pdf",
}
const reasoningPart = {
  type: "reasoning" as const,
  text: "Let me think about this...",
}
const sourceUrlPart = {
  type: "source-url" as const,
  url: "https://example.com",
  sourceId: "src-1",
}
const sourceDocPart = {
  type: "source-document" as const,
  title: "Doc",
  url: "https://doc.com",
  sourceId: "src-1",
  mediaType: "text/html",
}
const toolPart = {
  type: "tool-search" as const,
  toolCallId: "123",
  state: "output-available" as const,
  input: {},
  output: {},
}

describe("getTextFromParts", () => {
  it("extracts text from parts array", () => {
    expect(
      getTextFromParts([textPart, filePart, reasoningPart, textPart2])
    ).toBe("Hello world\nSecond paragraph")
  })

  it.each([
    ["undefined parts", undefined],
    ["no text parts", [filePart]],
    ["empty parts array", []],
  ])("returns empty string for %s", (_scenario, parts) => {
    expect(getTextFromParts(parts)).toBe("")
  })
})

describe("getFileAttachments", () => {
  it("extracts file attachments with all properties", () => {
    const message = createMessage([textPart, filePart])

    const attachments = getFileAttachments(message)

    expect(attachments).toHaveLength(1)
    expect(attachments[0]).toEqual({
      url: "https://example.com/image.png",
      contentType: "image/png",
      name: "image.png",
    })
  })

  it("derives filename from URL when not provided", () => {
    const message = createMessage([filePartNoName])

    const attachments = getFileAttachments(message)

    expect(attachments[0].name).toBe("document.pdf")
  })

  it("extracts multiple file attachments", () => {
    const message = createMessage([filePart, filePartNoName])

    expect(getFileAttachments(message)).toHaveLength(2)
  })

  it("returns empty array when no file parts", () => {
    const message = createMessage([textPart])

    expect(getFileAttachments(message)).toEqual([])
  })
})

describe("getReasoningFromParts", () => {
  it("extracts reasoning text", () => {
    expect(getReasoningFromParts([textPart, reasoningPart])).toBe(
      "Let me think about this..."
    )
  })

  it.each([
    ["undefined parts", undefined],
    ["no reasoning part", [textPart, filePart]],
  ])("returns undefined for %s", (_scenario, parts) => {
    expect(getReasoningFromParts(parts)).toBeUndefined()
  })
})

describe("isSourcePart", () => {
  it.each([
    ["source-url", sourceUrlPart, true],
    ["source-document", sourceDocPart, true],
    ["text", textPart, false],
    ["file", filePart, false],
    ["tool", toolPart, false],
  ])("returns %s for %s type", (_type, part, expected) => {
    expect(isSourcePart(part)).toBe(expected)
  })
})

describe("hasRenderableAssistantOutput", () => {
  it("waits through empty stream parts and detects renderable output", () => {
    expect(
      hasRenderableAssistantOutput(
        createMessage([{ type: "text", text: "" }]),
        true
      )
    ).toBe(false)
    expect(hasRenderableAssistantOutput(createMessage([textPart]), true)).toBe(
      true
    )
    expect(
      hasRenderableAssistantOutput(createMessage([reasoningPart]), true)
    ).toBe(true)
    expect(hasRenderableAssistantOutput(createMessage([toolPart]), true)).toBe(
      true
    )
    expect(
      hasRenderableAssistantOutput(createMessage([sourceUrlPart]), true)
    ).toBe(true)
  })
})
