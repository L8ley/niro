// @vitest-environment node

import { UsageLimitError } from "@/lib/api"
import { createSupabaseAdmin } from "@/lib/supabase/admin"
import { getImageGenerationTool } from "@/lib/tools/image-generation"
import { consumeDailyUsage, releaseDailyUsage } from "@/lib/usage"
import { createClient } from "@supabase/supabase-js"
import { generateImage } from "ai"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ai")>()),
  generateImage: vi.fn(),
}))

vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdmin: vi.fn() }))
vi.mock("@/lib/usage", () => ({
  consumeDailyUsage: vi.fn(),
  releaseDailyUsage: vi.fn(),
}))

describe("generateImage tool", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("returns a structured notice when the daily image limit is reached", async () => {
    vi.mocked(consumeDailyUsage).mockRejectedValue(
      new UsageLimitError(
        "Daily image generation limit reached.",
        new Date("2026-11-18T23:59:00Z")
      )
    )
    const { execute } = getImageGenerationTool({
      supabase: createClient("https://project.supabase.test", "test-key"),
      userId: "user-1",
      chatId: "chat-1",
    }).generateImage

    if (!execute) throw new Error("Image generation tool is missing execute")
    await expect(
      execute(
        { prompt: "A watercolor", size: "1024x1024" },
        { toolCallId: "image-1", messages: [] }
      )
    ).resolves.toEqual({
      code: "DAILY_LIMIT_REACHED",
      error: "Daily image generation limit reached.",
      resetAt: "2026-11-19T00:00:00.000Z",
    })
  })

  it("returns the reserved slot if image generation fails", async () => {
    const claimedAt = "2026-12-12T23:59:59Z"
    vi.mocked(consumeDailyUsage).mockResolvedValueOnce(claimedAt)
    vi.mocked(generateImage).mockRejectedValueOnce(
      new Error("Provider offline")
    )
    const { execute } = getImageGenerationTool({
      supabase: createClient("https://project.supabase.test", "test-key"),
      userId: "user-1",
      chatId: "chat-1",
    }).generateImage
    if (!execute) throw new Error("Image generation tool is missing execute")

    await expect(
      execute(
        { prompt: "A watercolor", size: "1024x1024" },
        { toolCallId: "image-1", messages: [] }
      )
    ).rejects.toThrow("Provider offline")
    expect(vi.mocked(generateImage).mock.calls[0][0].model).toMatchObject({
      modelId: "gpt-image-2.6-flare",
    })
    expect(releaseDailyUsage).toHaveBeenCalledWith("user-1", "image", claimedAt)
  })

  it("rejects source images that are not attached to the current chat", async () => {
    const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null })
    const eq = vi.fn(() => ({ eq, maybeSingle }))
    const supabase = {
      from: vi.fn(() => ({ select: vi.fn(() => ({ eq })) })),
    }
    const generateImage = getImageGenerationTool({
      supabase: supabase as never,
      userId: "user-1",
      chatId: "chat-1",
    }).generateImage as unknown as {
      execute: (input: {
        prompt: string
        size: "1024x1024"
        sourceImageUrl: string
      }) => Promise<unknown>
    }

    await expect(
      generateImage.execute({
        prompt: "Make this a watercolor",
        size: "1024x1024",
        sourceImageUrl:
          "https://project.supabase.co/storage/v1/object/public/chat-attachments/uploads/other.webp",
      })
    ).resolves.toEqual({
      error:
        "The source image must be an attachment or generated image from this chat.",
    })

    expect(maybeSingle).toHaveBeenCalledOnce()
    expect(consumeDailyUsage).not.toHaveBeenCalled()
  })

  it("edits an image from the chat and stores the result", async () => {
    const storageUrl = "https://project.supabase.test/storage/v1/object"
    const source = Uint8Array.of(1, 2, 3)
    const edited = Uint8Array.of(4, 5, 6, 7)
    const records: unknown[] = []
    const uploads: string[] = []
    const supabase = createClient("https://project.supabase.test", "test-key", {
      accessToken: async () => "user-token",
      global: {
        fetch: async (input) => {
          const url = String(input)
          if (url === `${storageUrl}/chat-attachments/uploads/photo.png`) {
            return new Response(source)
          }
          if (url.startsWith(`${storageUrl}/chat-attachments/generated/`)) {
            uploads.push(url)
            return Response.json({ Key: url, Id: "stored" })
          }
          return Response.json([{ file_type: "image/png" }])
        },
      },
    })
    vi.mocked(createSupabaseAdmin).mockReturnValue(
      createClient("https://project.supabase.test", "service-key", {
        accessToken: async () => "service-token",
        global: {
          fetch: async (_input, init) => {
            records.push(JSON.parse(String(init?.body)))
            return new Response(null, { status: 201 })
          },
        },
      })
    )
    vi.mocked(consumeDailyUsage).mockResolvedValueOnce("2026-12-12T00:00:00Z")
    vi.mocked(generateImage).mockResolvedValueOnce({
      image: { mediaType: "image/webp", uint8Array: edited },
    } as Awaited<ReturnType<typeof generateImage>>)
    const { execute } = getImageGenerationTool({
      supabase,
      userId: "user-1",
      chatId: "chat-1",
    }).generateImage
    if (!execute) throw new Error("Image generation tool is missing execute")

    const result = await execute(
      {
        prompt: "A watercolor",
        size: "1024x1024",
        model: "sunburst",
        sourceImageUrl: `${storageUrl}/public/chat-attachments/uploads/photo.png`,
      },
      { toolCallId: "image-1", messages: [] }
    )

    expect(vi.mocked(generateImage).mock.calls[0][0]).toMatchObject({
      model: { modelId: "gpt-image-2.6-sunburst" },
      providerOptions: { openai: { quality: "medium", outputFormat: "webp" } },
    })
    expect(vi.mocked(generateImage).mock.calls[0][0].prompt).toEqual({
      text: "A watercolor",
      images: [source],
    })
    const storedUrl = uploads[0].replace("/object/", "/object/public/")
    expect(result).toMatchObject({ url: storedUrl, mediaType: "image/webp" })
    expect(records).toEqual([
      {
        chat_id: "chat-1",
        user_id: "user-1",
        file_url: storedUrl,
        file_name: "A watercolor.webp",
        file_type: "image/webp",
        file_size: edited.length,
        accepts_file: true,
      },
      { accepts_file: false },
    ])
  })
})
