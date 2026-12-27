// @vitest-environment node
import { authorizeChat } from "@/app/api/chat/api"
import { getDailyUsage } from "@/app/api/rate-limits/api"
import { UsageLimitError } from "@/lib/api"
import {
  AUTH_DAILY_MESSAGE_LIMIT,
  AUTH_DAILY_MESSAGE_LIMIT_PRO,
  DAILY_FILE_UPLOAD_LIMIT,
  DAILY_FILE_UPLOAD_LIMIT_PRO,
  DAILY_IMAGE_GENERATION_LIMIT,
  DAILY_IMAGE_GENERATION_LIMIT_PRO,
  DAILY_LIMIT_PRO_MODELS,
  DAILY_VOICE_INPUT_LIMIT,
  DAILY_VOICE_INPUT_LIMIT_PRO,
  FREE_MODELS_IDS,
} from "@/lib/config"
import { consumeDailyUsage, releaseDailyUsage } from "@/lib/usage"
import { getUserKey } from "@/lib/user-keys"
import type { Database } from "@niro/shared/database.types"
import { createClient } from "@supabase/supabase-js"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/supabase/config", () => ({
  supabaseUrl: "https://test.supabase.test",
}))
vi.mock("@/lib/user-keys", () => ({ getUserKey: vi.fn() }))

const userId = "test-user"
const free = FREE_MODELS_IDS[0]
const pro = "openrouter:anthropic/paid"
const today = "2026-11-17T00:01:00Z"
const yesterday = "2026-11-16T23:59:00Z"

function account(
  row: Partial<Database["public"]["Tables"]["users"]["Row"]> | null,
  status = 200
) {
  return createClient<Database>("https://test.supabase.test", "test-key", {
    accessToken: async () => "user-token",
    global: {
      fetch: async (input) => {
        const path = new URL(String(input)).pathname
        if (path !== "/rest/v1/users") throw new Error("Unexpected table")
        if (status !== 200)
          return Response.json({ message: "DB connection failed" }, { status })
        return Response.json(row ? [row] : [])
      },
    },
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(new Date("2026-11-17T00:05:00Z"))
  vi.mocked(getUserKey).mockResolvedValue(null)
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-service-key")
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

describe("daily usage", () => {
  it.each([
    [
      false,
      {
        dailyLimit: AUTH_DAILY_MESSAGE_LIMIT,
        imageLimit: DAILY_IMAGE_GENERATION_LIMIT,
        fileUploadLimit: DAILY_FILE_UPLOAD_LIMIT,
        voiceLimit: DAILY_VOICE_INPUT_LIMIT,
      },
    ],
    [
      true,
      {
        dailyLimit: AUTH_DAILY_MESSAGE_LIMIT_PRO,
        imageLimit: DAILY_IMAGE_GENERATION_LIMIT_PRO,
        fileUploadLimit: DAILY_FILE_UPLOAD_LIMIT_PRO,
        voiceLimit: DAILY_VOICE_INPUT_LIMIT_PRO,
      },
    ],
  ] as const)(
    "reports today's counts and plan limits for premium=%s",
    async (premium, limits) => {
      const usage = await getDailyUsage(
        account({
          daily_message_count: 5,
          daily_reset: today,
          daily_pro_message_count: 2,
          daily_pro_reset: today,
          daily_image_count: 1,
          daily_image_reset: today,
          daily_upload_count: 2,
          daily_upload_reset: today,
          daily_voice_count: 3,
          daily_voice_reset: today,
          premium,
        }),
        userId
      )
      expect(usage).toEqual({
        dailyCount: 5,
        dailyProCount: 2,
        dailyImageCount: 1,
        dailyFileUploadCount: 2,
        dailyVoiceCount: 3,
        ...limits,
        resetAt: "2026-11-18T00:00:00.000Z",
      })
    }
  )

  it("reports independent UTC resets and permits the first request of a new day", async () => {
    const supabase = account({
      daily_message_count: 500,
      daily_reset: yesterday,
      daily_pro_message_count: 2,
      daily_pro_reset: today,
      daily_image_count: 3,
      daily_image_reset: null,
      daily_upload_count: 50,
      daily_upload_reset: yesterday,
      daily_voice_count: 4,
      daily_voice_reset: today,
      premium: true,
    })
    expect(await getDailyUsage(supabase, userId)).toMatchObject({
      dailyCount: 0,
      dailyProCount: 2,
      dailyImageCount: 0,
      dailyFileUploadCount: 0,
      dailyVoiceCount: 4,
    })
    await expect(
      authorizeChat({ supabase, userId, model: free })
    ).resolves.toMatchObject({ quota: "message" })
  })

  it("ignores yesterday's exhausted premium model count", async () => {
    const supabase = account({
      premium: true,
      daily_pro_message_count: DAILY_LIMIT_PRO_MODELS,
      daily_pro_reset: yesterday,
    })
    await expect(
      authorizeChat({ supabase, userId, model: pro })
    ).resolves.toMatchObject({ quota: "pro" })
  })

  it.each([free, pro])(
    "rejects an exhausted quota before preparing the chat for %s",
    async (model) => {
      const supabase = account({
        premium: false,
        daily_message_count: AUTH_DAILY_MESSAGE_LIMIT,
        daily_reset: today,
        daily_pro_message_count: DAILY_LIMIT_PRO_MODELS,
        daily_pro_reset: today,
      })
      vi.mocked(getUserKey).mockResolvedValue("own-key")
      await expect(authorizeChat({ supabase, userId, model })).rejects.toThrow(
        UsageLimitError
      )
    }
  )

  it("requires premium access or a user key for paid models", async () => {
    const request = {
      supabase: account({ premium: false }),
      userId,
      model: pro,
    }
    await expect(authorizeChat(request)).rejects.toMatchObject({
      statusCode: 403,
    })
    vi.mocked(getUserKey).mockResolvedValue("own-key")
    await expect(authorizeChat(request)).resolves.toEqual({
      apiKey: "own-key",
      quota: "pro",
    })
  })

  it("does not assume unused quota for a missing account or a failed read", async () => {
    await expect(getDailyUsage(account(null), userId)).rejects.toThrow(
      "User record not found"
    )
    await expect(
      getDailyUsage(account(null, 400), userId)
    ).rejects.toMatchObject({
      message: "Couldn't load usage. Please try again.",
      cause: { message: "DB connection failed" },
    })
  })
})

describe("atomic quota claims", () => {
  it.each([
    ["message", AUTH_DAILY_MESSAGE_LIMIT, AUTH_DAILY_MESSAGE_LIMIT_PRO],
    ["pro", DAILY_LIMIT_PRO_MODELS, DAILY_LIMIT_PRO_MODELS],
    ["image", DAILY_IMAGE_GENERATION_LIMIT, DAILY_IMAGE_GENERATION_LIMIT_PRO],
    ["upload", DAILY_FILE_UPLOAD_LIMIT, DAILY_FILE_UPLOAD_LIMIT_PRO],
    ["voice", DAILY_VOICE_INPUT_LIMIT, DAILY_VOICE_INPUT_LIMIT_PRO],
  ] as const)(
    "uses the reported limits for %s",
    async (kind, limit, premiumLimit) => {
      const request = vi.fn(
        async (_input: RequestInfo | URL, _init?: RequestInit) =>
          Response.json(today)
      )
      vi.stubGlobal("fetch", request)
      expect(await consumeDailyUsage(userId, kind)).toBe(today)
      const [url, options] = request.mock.calls[0]
      expect(String(url)).toMatch(/\/rpc\/consume_daily_usage$/)
      expect(JSON.parse(String(options?.body))).toEqual({
        p_user_id: userId,
        p_kind: kind,
        p_limit: limit,
        p_premium_limit: premiumLimit,
      })
    }
  )

  it.each(["message", "pro", "image", "upload", "voice"] as const)(
    "rejects a concurrent %s claim at capacity",
    async (kind) => {
      vi.stubGlobal("fetch", async () => Response.json(null))
      await expect(consumeDailyUsage(userId, kind)).rejects.toThrow(
        UsageLimitError
      )
    }
  )

  it.each(["message", "pro", "image", "upload", "voice"] as const)(
    "fails closed on a %s database error",
    async (kind) => {
      vi.stubGlobal("fetch", async () =>
        Response.json({ message: "RPC failed" }, { status: 400 })
      )
      await expect(consumeDailyUsage(userId, kind)).rejects.toMatchObject({
        statusCode: 503,
      })
    }
  )

  it.each(["image", "upload", "voice"] as const)(
    "releases only an unused %s slot from the original UTC day",
    async (kind) => {
      const request = vi.fn(
        async (_input: RequestInfo | URL, _init?: RequestInit) =>
          new Response(null, { status: 204 })
      )
      vi.stubGlobal("fetch", request)
      await releaseDailyUsage(userId, kind, yesterday)
      const [url, options] = request.mock.calls[0]
      expect(String(url)).toMatch(/\/rpc\/release_daily_usage$/)
      expect(JSON.parse(String(options?.body))).toEqual({
        p_user_id: userId,
        p_kind: kind,
        p_claimed_at: yesterday,
      })
    }
  )
})
