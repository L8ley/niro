// @vitest-environment node

import { GET } from "@/app/api/attachments/[...path]/route"
import { authenticateRequest } from "@/lib/auth/authenticate-request"
import type { Database } from "@niro/shared/database.types"
import { createClient } from "@supabase/supabase-js"
import { afterEach, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/auth/authenticate-request", () => ({
  authenticateRequest: vi.fn(),
}))

const supabaseUrl = "https://project.supabase.test"
const ownedPaths = ["uploads/photo.png", "uploads/budget.xlsx"]
const signRequests: { expiresIn: number; paths: string[] }[] = []

afterEach(() => {
  vi.resetAllMocks()
  signRequests.length = 0
})

// Stands in for the storage policy that limits each user to their own files.
function signIn(userId: string) {
  const supabase = createClient<Database>(supabaseUrl, "test-key", {
    accessToken: async () => userId,
    global: {
      fetch: async (_url, init) => {
        const isOwner =
          new Headers(init?.headers).get("authorization") === "Bearer owner"
        const request = JSON.parse(String(init?.body))
        signRequests.push(request)
        return Response.json(
          request.paths.map((path: string) =>
            isOwner && ownedPaths.includes(path)
              ? {
                  path,
                  signedURL: `/object/sign/chat-attachments/${path}?token=temporary`,
                  error: null,
                }
              : { path, signedURL: null, error: "Not found" }
          )
        )
      },
    },
  })
  vi.mocked(authenticateRequest).mockResolvedValue({ userId, supabase })
}

function openFile(...path: string[]) {
  return GET(
    new Request(`https://niro.test/api/attachments/${path.join("/")}`),
    { params: Promise.resolve({ path }) }
  )
}

it("sends the owner to a temporary link that isn't cached past its expiry", async () => {
  signIn("owner")
  const response = await openFile("uploads", "photo.png")

  expect(response.status).toBe(302)
  expect(response.headers.get("location")).toBe(
    `${supabaseUrl}/storage/v1/object/sign/chat-attachments/uploads/photo.png?token=temporary`
  )
  const [, maxAge] =
    response.headers.get("cache-control")?.match(/^private, max-age=(\d+)$/) ??
    []
  expect(Number(maxAge)).toBeGreaterThan(0)
  expect(Number(maxAge)).toBeLessThan(signRequests[0].expiresIn)
})

it("still opens an Excel file uploaded before they were turned away", async () => {
  signIn("owner")
  const response = await openFile("uploads", "budget.xlsx")

  expect(response.status).toBe(302)
  expect(response.headers.get("location")).toContain("/uploads/budget.xlsx?")
})

it.each([
  { user: "someone-else", file: "photo.png" },
  { user: "owner", file: "missing.png" },
])("returns not found when $user opens $file", async ({ user, file }) => {
  signIn(user)
  const response = await openFile("uploads", file)

  expect(response.status).toBe(404)
  expect(response.headers.get("location")).toBeNull()
})

it("turns away signed-out visitors", async () => {
  vi.mocked(authenticateRequest).mockResolvedValue({
    userId: null,
    supabase: null,
  })
  expect((await openFile("uploads", "photo.png")).status).toBe(401)
})
