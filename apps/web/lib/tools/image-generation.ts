import { UsageLimitError } from "@/lib/api"
import { storeChatFile } from "@/lib/attachment-storage"
import {
  CHAT_ATTACHMENTS_BUCKET,
  GENERATED_IMAGE_DIRECTORY,
  getStoredFilePath,
} from "@/lib/attachment-url"
import type { SupabaseClientType } from "@/lib/supabase/types"
import { consumeDailyUsage, releaseDailyUsage } from "@/lib/usage"
import { openai, type OpenAIImageModelGenerationOptions } from "@ai-sdk/openai"
import {
  generateImage,
  isFileUIPart,
  NoImageGeneratedError,
  tool,
  type ToolSet,
  type UIMessage,
} from "ai"
import { z } from "zod"

type ImageToolContext = {
  supabase: SupabaseClientType
  userId: string
  chatId: string
}

export function getImageGenerationTool({
  supabase,
  userId,
  chatId,
}: ImageToolContext): ToolSet {
  return {
    generateImage: tool({
      description:
        "Generate an image from a text description, or edit an existing image. Use this whenever the user asks to create, draw, design, or illustrate an image. To edit or restyle an existing image, pass its URL as sourceImageUrl and describe the desired changes in the prompt.",
      inputSchema: z.object({
        model: z
          .enum(["flare", "sunburst"])
          .optional()
          .describe(
            "Use Flare by default. Use Sunburst for dense text, precise layouts or intricate edits. Honor an explicit request for either model."
          ),
        prompt: z
          .string()
          .min(3)
          .describe(
            "A detailed description of the image to generate, or of the changes to make to the source image."
          ),
        size: z
          .enum(["1024x1024", "1536x1024", "1024x1536"])
          .default("1024x1024")
          .describe(
            "Image dimensions. Use a wide or tall size when it suits the subject."
          ),
        sourceImageUrl: z
          .string()
          .url()
          .optional()
          .describe(
            "URL of an existing image from this chat to edit (a user attachment or a previously generated image). Omit to create a new image."
          ),
      }),
      execute: async ({ prompt, size, sourceImageUrl, model = "flare" }) => {
        let sourceImage: Uint8Array | undefined
        if (sourceImageUrl) {
          const { data: attachment, error } = await supabase
            .from("chat_attachments")
            .select("file_type")
            .eq("chat_id", chatId)
            .eq("user_id", userId)
            .eq("file_url", sourceImageUrl)
            .maybeSingle()

          if (error) {
            throw new Error(`Failed to validate source image: ${error.message}`)
          }
          if (!attachment?.file_type?.startsWith("image/")) {
            return {
              error:
                "The source image must be an attachment or generated image from this chat.",
            }
          }
          const path = getStoredFilePath(sourceImageUrl)
          if (!path) return { error: "Could not load the source image." }
          const { data: stored, error: downloadError } = await supabase.storage
            .from(CHAT_ATTACHMENTS_BUCKET)
            .download(path)
          if (downloadError) {
            console.error("Failed to load source image:", downloadError)
            return { error: "Could not load the source image." }
          }
          sourceImage = new Uint8Array(await stored.arrayBuffer())
        }

        let claimedAt: string | undefined
        try {
          claimedAt = await consumeDailyUsage(userId, "image")
          const result = await generateImage({
            model: openai.image(`gpt-image-2.6-${model}`),
            prompt: sourceImage
              ? { text: prompt, images: [sourceImage] }
              : prompt,
            size,
            providerOptions: {
              openai: {
                quality: "medium",
                outputFormat: "webp",
              } satisfies OpenAIImageModelGenerationOptions,
            },
            abortSignal: AbortSignal.timeout(90_000),
          })
          const image = result.image
          const ext = image.mediaType.split("/")[1] ?? "png"
          const url = await storeChatFile(supabase, {
            chatId,
            userId,
            directory: GENERATED_IMAGE_DIRECTORY,
            extension: ext,
            name: `${prompt.slice(0, 60)}.${ext}`,
            mediaType: image.mediaType,
            body: image.uint8Array,
            sizeBytes: image.uint8Array.length,
          })

          return { url, prompt, mediaType: image.mediaType, size }
        } catch (err) {
          if (err instanceof UsageLimitError) {
            return { error: err.message, code: err.code, resetAt: err.resetAt }
          }
          if (claimedAt) await releaseDailyUsage(userId, "image", claimedAt)
          if (NoImageGeneratedError.isInstance(err)) {
            return {
              error:
                "Image generation failed. Please try again with a different prompt.",
            }
          }
          throw err
        }
      },
    }),
  }
}

// Uploaded images reach the model as vision input only — the model can't read
// back the attachment URL to pass into sourceImageUrl. Surface it as text.
export function annotateImageAttachmentUrls(
  messages: UIMessage[]
): UIMessage[] {
  return messages.map((msg) => {
    if (msg.role !== "user") return msg
    const imageUrls = msg.parts
      .filter(isFileUIPart)
      .filter((part) => part.mediaType?.startsWith("image/"))
      .map((part) => part.url)
    if (imageUrls.length === 0) return msg
    return {
      ...msg,
      parts: [
        ...msg.parts,
        {
          type: "text" as const,
          text: `[Attached image URL${imageUrls.length > 1 ? "s" : ""}: ${imageUrls.join(", ")}]`,
        },
      ],
    }
  })
}
