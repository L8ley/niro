import {
  dailyLimitNoticeSchema,
  type DailyLimitNotice,
} from "@/lib/daily-usage"
import { getSources } from "@/lib/get-sources"
import { type Attachment } from "@niro/shared/uploads"
import {
  isFileUIPart,
  isReasoningUIPart,
  isStaticToolUIPart,
  isTextUIPart,
  type UIMessage,
} from "ai"
import { z } from "zod"

export type { Attachment }

const replyMetadata = z.object({ model: z.string() })

export function getReplyModel(message: UIMessage): string | undefined {
  return replyMetadata.safeParse(message.metadata).data?.model
}

export function getTextFromParts(
  parts: UIMessage["parts"] | undefined
): string {
  if (!parts) return ""
  return parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join("\n")
}

export function getFileAttachments(message: UIMessage): Attachment[] {
  return message.parts.filter(isFileUIPart).map((part) => ({
    url: part.url,
    contentType: part.mediaType,
    name: part.filename || part.url.split("/").pop() || "file",
  }))
}

export function getReasoningFromParts(
  parts: UIMessage["parts"] | undefined
): string | undefined {
  if (!parts) return undefined
  const reasoningPart = parts.find(isReasoningUIPart)
  return reasoningPart?.text
}

export function isSourcePart(part: UIMessage["parts"][number]): boolean {
  return part.type === "source-url" || part.type === "source-document"
}

export function hasRenderableAssistantOutput(
  message: UIMessage,
  showToolInvocations: boolean
): boolean {
  if (message.role !== "assistant") return false
  return message.parts.some((part) => {
    if (isTextUIPart(part) || isReasoningUIPart(part)) {
      return part.text.trim().length > 0
    }
    if (part.type === "tool-generateImage") {
      return Boolean(
        getPendingImageGeneration([part]) ||
        getGeneratedImagesFromParts([part]).length ||
        getImageGenerationLimit([part])
      )
    }
    if (isStaticToolUIPart(part) && showToolInvocations) return true
    if (isSourcePart(part) || isStaticToolUIPart(part)) {
      return getSources([part]).length > 0
    }
    return false
  })
}

export type GeneratedImage = {
  url: string
  prompt?: string
  mediaType?: string
  size?: string
}

export function getGeneratedImagesFromParts(
  parts: UIMessage["parts"] | undefined
): GeneratedImage[] {
  if (!parts) return []
  return parts
    .filter(
      (part) =>
        isStaticToolUIPart(part) &&
        part.type === "tool-generateImage" &&
        part.state === "output-available"
    )
    .map((part) => (part as { output?: GeneratedImage }).output)
    .filter((output): output is GeneratedImage => Boolean(output?.url))
}

export function getPendingImageGeneration(
  parts: UIMessage["parts"] | undefined
): { size?: string } | null {
  if (!parts) return null
  const pending = parts.find(
    (part) =>
      isStaticToolUIPart(part) &&
      part.type === "tool-generateImage" &&
      part.state !== "output-available" &&
      part.state !== "output-error"
  )
  if (!pending) return null
  return { size: (pending as { input?: { size?: string } }).input?.size }
}

export function getImageGenerationLimit(
  parts: UIMessage["parts"] | undefined
): DailyLimitNotice | undefined {
  for (const part of parts ?? []) {
    if (
      part.type === "tool-generateImage" &&
      part.state === "output-available"
    ) {
      const notice = dailyLimitNoticeSchema.safeParse(part.output)
      if (notice.success) return notice.data
    }
  }
}
