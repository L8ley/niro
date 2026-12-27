import { DELETE, GET } from "@/app/api/memories/route"
import { authenticateRequest } from "@/lib/auth/authenticate-request"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const USER_ID = "user-1"
const OWN_MEMORY_ID = "11111111-1111-4111-8111-111111111111"
const SECOND_OWN_MEMORY_ID = "22222222-2222-4222-8222-222222222222"
const OTHER_MEMORY_ID = "33333333-3333-4333-8333-333333333333"

type StoredMemory = { id: string; user_id: string; created_at: string }

const CREATED_AT = "2026-11-17T00:00:00.000Z"
const store: { memories: StoredMemory[] } = { memories: [] }

vi.mock("@/lib/auth/authenticate-request", () => ({
  authenticateRequest: vi.fn(),
}))

const storedMemory = (id: string, userId: string): StoredMemory => ({
  id,
  user_id: userId,
  created_at: CREATED_AT,
})

const listedMemory = (id: string) => ({
  id,
  userId: USER_ID,
  createdAt: CREATED_AT,
})

// Like the real API, deleting by ID ignores who owns the memory.
async function mem0Api(input: string, init: RequestInit = {}) {
  const url = new URL(input)
  const route = `${init.method} ${url.pathname}`

  if (route === "GET /v1/ping/") return Response.json({ status: "ok" })
  if (route === "POST /v3/memories/") {
    const { filters } = JSON.parse(String(init.body))
    if (!filters?.user_id) return new Response("", { status: 400 })
    const page = Number(url.searchParams.get("page") ?? 1)
    const pageSize = Number(url.searchParams.get("page_size") ?? 100)
    const matches = store.memories.filter(
      ({ user_id }) => user_id === filters.user_id
    )
    return Response.json({
      count: matches.length,
      next: page * pageSize < matches.length ? `${url}` : null,
      previous: null,
      results: matches.slice((page - 1) * pageSize, page * pageSize),
    })
  }
  if (route === "DELETE /v1/memories/") {
    const userId = url.searchParams.get("user_id")
    if (!userId) return new Response("", { status: 400 })
    store.memories = store.memories.filter(({ user_id }) => user_id !== userId)
    return Response.json({ message: "Memories deleted" })
  }
  if (route.startsWith("DELETE /v1/memories/")) {
    const memoryId = url.pathname.split("/")[3]
    store.memories = store.memories.filter(({ id }) => id !== memoryId)
    return Response.json({ message: "Memory deleted" })
  }
  return new Response("", { status: 404 })
}

const remainingIds = () => store.memories.map(({ id }) => id)

function addOlderMemories(count: number): string[] {
  const ids = Array.from({ length: count }, () => crypto.randomUUID())
  store.memories.push(...ids.map((id) => storedMemory(id, USER_ID)))
  return ids
}

function deleteRequest(body: string) {
  return new Request("http://localhost/api/memories", {
    method: "DELETE",
    body,
  })
}

function signInAs(userId: string | null) {
  vi.mocked(authenticateRequest).mockResolvedValue({
    userId,
    supabase: userId ? {} : null,
  } as never)
}

beforeEach(() => {
  vi.stubEnv("MEM0_API_KEY", "test-key")
  vi.stubGlobal("fetch", mem0Api)
  signInAs(USER_ID)
  store.memories = [
    storedMemory(OWN_MEMORY_ID, USER_ID),
    storedMemory(SECOND_OWN_MEMORY_ID, USER_ID),
    storedMemory(OTHER_MEMORY_ID, "user-2"),
  ]
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it("explains that memory needs a Mem0 key", async () => {
  vi.stubEnv("MEM0_API_KEY", "")

  expect((await GET()).status).toBe(503)
  expect((await DELETE(deleteRequest('{"all":true}'))).status).toBe(503)
  expect(remainingIds()).toHaveLength(3)
})

describe("GET /api/memories", () => {
  it("lists only the signed-in user's memories", async () => {
    const response = await GET()

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual([
      listedMemory(OWN_MEMORY_ID),
      listedMemory(SECOND_OWN_MEMORY_ID),
    ])
  })

  it("lists memories past Mem0's first page", async () => {
    const ids = addOlderMemories(250)

    const response = await GET()

    const listed: { id: string }[] = await response.json()
    expect(listed.map(({ id }) => id)).toEqual([
      OWN_MEMORY_ID,
      SECOND_OWN_MEMORY_ID,
      ...ids,
    ])
  })

  it("requires sign-in", async () => {
    signInAs(null)

    const response = await GET()

    expect(response.status).toBe(401)
  })
})

describe("DELETE /api/memories", () => {
  it("deletes one of the user's memories", async () => {
    const response = await DELETE(
      deleteRequest(JSON.stringify({ memoryId: OWN_MEMORY_ID }))
    )

    expect(response.status).toBe(200)
    expect(remainingIds()).toEqual([SECOND_OWN_MEMORY_ID, OTHER_MEMORY_ID])
  })

  it("deletes a memory past Mem0's first page", async () => {
    const oldestId = addOlderMemories(250).at(-1)!

    const response = await DELETE(
      deleteRequest(JSON.stringify({ memoryId: oldestId }))
    )

    expect(response.status).toBe(200)
    expect(remainingIds()).not.toContain(oldestId)
    expect(remainingIds()).toHaveLength(252)
  })

  it("does not delete another user's memory", async () => {
    const response = await DELETE(
      deleteRequest(JSON.stringify({ memoryId: OTHER_MEMORY_ID }))
    )

    expect(response.status).toBe(404)
    expect(remainingIds()).toHaveLength(3)
  })

  it("deletes only the user's memories when asked to delete all", async () => {
    const response = await DELETE(deleteRequest(JSON.stringify({ all: true })))

    expect(response.status).toBe(200)
    expect(remainingIds()).toEqual([OTHER_MEMORY_ID])
  })

  it.each([
    ["an unreadable body", "{"],
    ["an empty object", "{}"],
    ["a misspelled key", JSON.stringify({ memoryID: OWN_MEMORY_ID })],
    ["an empty ID", JSON.stringify({ memoryId: "" })],
    [
      "an ID that would change the upstream URL",
      JSON.stringify({ memoryId: "?user_id=user-2&x=" }),
    ],
    [
      "both an ID and delete all",
      JSON.stringify({ memoryId: OWN_MEMORY_ID, all: true }),
    ],
  ])("rejects %s without deleting anything", async (_description, body) => {
    const response = await DELETE(deleteRequest(body))

    expect(response.status).toBe(400)
    expect(remainingIds()).toHaveLength(3)
  })

  it("requires sign-in", async () => {
    signInAs(null)

    const response = await DELETE(deleteRequest(JSON.stringify({ all: true })))

    expect(response.status).toBe(401)
    expect(remainingIds()).toHaveLength(3)
  })
})
