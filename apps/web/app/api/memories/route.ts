import { authenticateRequest } from "@/lib/auth/authenticate-request"
import { MemoryClient, type Memory } from "mem0ai"
import { NextResponse } from "next/server"
import { z } from "zod"

const MAX_MEMORIES_PER_PAGE = 200

const deleteMemoriesSchema = z.union([
  z.strictObject({ memoryId: z.guid() }),
  z.strictObject({ all: z.literal(true) }),
])

function getMemoryClient(): MemoryClient | null {
  const apiKey = process.env.MEM0_API_KEY
  return apiKey ? new MemoryClient({ apiKey }) : null
}

function memoryUnavailable(): NextResponse {
  return NextResponse.json(
    { error: "Memory is not configured on this server" },
    { status: 503 }
  )
}

async function getUserMemories(
  client: MemoryClient,
  userId: string
): Promise<Memory[]> {
  const memories: Memory[] = []
  let hasNextPage = true
  for (let page = 1; hasNextPage; page++) {
    const { results, next } = await client.getAll({
      // The client sends filter names as written, so this has to be user_id.
      filters: { user_id: userId },
      page,
      pageSize: MAX_MEMORIES_PER_PAGE,
    })
    memories.push(...results)
    hasNextPage = Boolean(next)
  }
  return memories
}

export async function GET() {
  const { userId } = await authenticateRequest()
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const client = getMemoryClient()
  if (!client) return memoryUnavailable()

  return NextResponse.json(await getUserMemories(client, userId))
}

export async function DELETE(request: Request) {
  const { userId } = await authenticateRequest()
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const parsed = deleteMemoriesSchema.safeParse(
    await request.json().catch(() => undefined)
  )
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid memory request" },
      { status: 400 }
    )
  }

  const client = getMemoryClient()
  if (!client) return memoryUnavailable()

  if ("all" in parsed.data) {
    await client.deleteAll({ userId })
    return NextResponse.json({ success: true })
  }

  // Mem0 deletes by ID alone, so ownership has to be checked here.
  const { memoryId } = parsed.data
  const memories = await getUserMemories(client, userId)
  if (!memories.some(({ id }) => id === memoryId)) {
    return NextResponse.json({ error: "Memory not found" }, { status: 404 })
  }

  await client.delete(memoryId)
  return NextResponse.json({ success: true })
}
