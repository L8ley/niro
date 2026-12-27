import { updateSession } from "@/lib/supabase/middleware"
import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

type SetAll = (
  cookies: { name: string; value: string; options: { path: string } }[],
  headers: Record<string, string>
) => void

const mocks = vi.hoisted(() => ({
  getClaims: vi.fn(),
  setAll: undefined as SetAll | undefined,
}))

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(
    (_url: string, _key: string, options: { cookies: { setAll: SetAll } }) => {
      mocks.setAll = options.cookies.setAll
      return { auth: { getClaims: mocks.getClaims } }
    }
  ),
}))

describe("updateSession", () => {
  beforeEach(() => vi.clearAllMocks())

  it("forwards refreshed cookies and cache headers", async () => {
    mocks.getClaims.mockImplementation(async () => {
      mocks.setAll?.(
        [{ name: "sb-token", value: "refreshed", options: { path: "/" } }],
        { "Cache-Control": "private, no-store" }
      )
      return { data: null, error: null }
    })

    const response = await updateSession(
      new NextRequest("https://example.com/settings")
    )

    expect(mocks.getClaims).toHaveBeenCalledOnce()
    expect(response.cookies.get("sb-token")?.value).toBe("refreshed")
    expect(response.headers.get("cache-control")).toBe("private, no-store")
  })
})
