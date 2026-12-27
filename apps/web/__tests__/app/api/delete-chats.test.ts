// @vitest-environment node

import { DELETE as deleteChat } from "@/app/api/chats/[chatId]/route"
import { DELETE as deleteProject } from "@/app/api/projects/[projectId]/route"
import { authenticateRequest } from "@/lib/auth/authenticate-request"
import type { Database } from "@niro/shared/database.types"
import { createClient } from "@supabase/supabase-js"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/auth/authenticate-request", () => ({
  authenticateRequest: vi.fn(),
}))

const supabaseUrl = "https://project.supabase.test"
const chatId = "11111111-1111-4111-8111-111111111111"
const projectId = "22222222-2222-4222-8222-222222222222"

const backend = {
  storedPaths: new Set<string>(),
  records: [] as { file_url: string }[],
  deleted: [] as string[],
  isStorageDown: false,
}

async function respond(input: RequestInfo | URL, init?: RequestInit) {
  const { pathname, searchParams } = new URL(String(input))

  if (pathname === "/storage/v1/object/chat-attachments") {
    if (backend.isStorageDown) {
      return Response.json({ message: "Storage unavailable" }, { status: 503 })
    }
    const { prefixes } = JSON.parse(String(init?.body))
    for (const path of prefixes) backend.storedPaths.delete(path)
    return Response.json([])
  }
  if (pathname === "/rest/v1/chat_attachments") {
    const isInScope =
      searchParams.get("chats.id") === `eq.${chatId}` ||
      searchParams.get("chats.project_id") === `eq.${projectId}`
    const from = Number(searchParams.get("offset"))
    const to = from + Number(searchParams.get("limit"))
    return Response.json(isInScope ? backend.records.slice(from, to) : [])
  }
  if (init?.method === "DELETE") {
    backend.deleted.push(`${pathname}?${searchParams}`)
    return new Response(null, { status: 204 })
  }
  throw new Error(`Unexpected request: ${pathname}`)
}

beforeEach(() => {
  backend.deleted = []
  backend.isStorageDown = false
  backend.records = Array.from({ length: 101 }, (_, index) => ({
    file_url: `${supabaseUrl}/storage/v1/object/public/chat-attachments/uploads/${index}.png`,
  }))
  backend.storedPaths = new Set([
    ...backend.records.map((_, index) => `uploads/${index}.png`),
    "uploads/another-chat.png",
  ])
  vi.mocked(authenticateRequest).mockResolvedValue({
    userId: "owner",
    supabase: createClient<Database>(supabaseUrl, "test-key", {
      accessToken: async () => "user-token",
      global: { fetch: respond },
    }),
  })
})

afterEach(() => {
  vi.resetAllMocks()
})

const request = new Request("https://niro.test", { method: "DELETE" })
const cases = [
  {
    kind: "chat",
    remove: (id = chatId) =>
      deleteChat(request, { params: Promise.resolve({ chatId: id }) }),
    deleted: `/rest/v1/chats?id=eq.${chatId}&user_id=eq.owner`,
  },
  {
    kind: "project",
    remove: (id = projectId) =>
      deleteProject(request, { params: Promise.resolve({ projectId: id }) }),
    deleted: `/rest/v1/projects?id=eq.${projectId}&user_id=eq.owner`,
  },
]

it.each(cases)("deletes a $kind with every file in it", async (target) => {
  const response = await target.remove()

  expect(response.status).toBe(204)
  expect([...backend.storedPaths]).toEqual(["uploads/another-chat.png"])
  expect(backend.deleted).toEqual([target.deleted])
})

it.each(cases)(
  "keeps the $kind when its files can't be deleted, so a retry finishes the job",
  async ({ remove }) => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    backend.isStorageDown = true
    const response = await remove()

    expect(response.status).toBe(500)
    expect(backend.deleted).toEqual([])

    backend.isStorageDown = false
    expect((await remove()).status).toBe(204)
    expect(backend.storedPaths.size).toBe(1)
  }
)

it.each(cases)(
  "deletes a $kind that has an unrecognized record",
  async (target) => {
    backend.records = [{ file_url: "https://example.org/photo.png" }]

    expect((await target.remove()).status).toBe(204)
    expect(backend.storedPaths.size).toBe(102)
    expect(backend.deleted).toEqual([target.deleted])
  }
)

it.each(cases)("rejects an invalid $kind ID", async ({ remove }) => {
  expect((await remove("not-an-id")).status).toBe(400)
  expect(backend.deleted).toEqual([])
})

it.each(cases)("requires sign-in to delete a $kind", async ({ remove }) => {
  vi.mocked(authenticateRequest).mockResolvedValue({
    userId: null,
    supabase: null,
  })
  expect((await remove()).status).toBe(401)
  expect(backend.storedPaths.size).toBe(102)
})
