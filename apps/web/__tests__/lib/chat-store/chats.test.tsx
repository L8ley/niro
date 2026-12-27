import { respondWithRows } from "@/__tests__/fake-postgrest"
import { ChatsProvider, useChats } from "@/lib/chat-store/chats/provider"
import { TanstackQueryProvider } from "@/lib/tanstack-query/tanstack-query-provider"
import { toast } from "@/lib/toast"
import type { Tables } from "@niro/shared/database.types"
import { useQueryClient } from "@tanstack/react-query"
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

type ChatRow = Tables<"chats">
type RowListener = (row: Partial<ChatRow> & { id: string }) => void

const backend = vi.hoisted(() => ({
  fetch: vi.fn<typeof fetch>(),
  listeners: new Set<unknown>(),
}))

vi.mock("@/lib/toast", () => ({ toast: vi.fn() }))
vi.mock("@/lib/supabase/client", async () => {
  const { createClient } = await import("@supabase/supabase-js")
  const client = createClient("https://project.supabase.test", "test-key", {
    accessToken: async () => "user-token",
    global: { fetch: (input, init) => backend.fetch(input, init) },
  })
  return { createClient: () => client }
})
vi.mock("@/lib/supabase/realtime", () => ({
  subscribeToRowUpdates: (_source: unknown, onUpdate: unknown) => {
    backend.listeners.add(onUpdate)
    return () => backend.listeners.delete(onUpdate)
  },
}))

const USER_ID = "user-1"
const OLD_ID = "00000000-0000-4000-8000-000000000001"
const RECENT_ID = "00000000-0000-4000-8000-000000000002"
const UNUSED_ID = "00000000-0000-4000-8000-000000000003"
const NEW_ID = "00000000-0000-4000-8000-000000000004"
/** Longer than the query library spends trying a failed request again. */
const RETRIES_MS = 60_000

const errorNotice = expect.objectContaining({
  title: expect.any(String),
  status: "error",
})

let savedChats: ChatRow[]
let usedChatIds: Set<string>
let writes: { method: string; path: string; body: unknown }[]
let nextWrite: Promise<"saved" | "failed">
let nextRead: Promise<void>

function chatRow(id: string, title: string, updatedAt: string): ChatRow {
  return {
    id,
    title,
    user_id: USER_ID,
    model: "model-1",
    created_at: updatedAt,
    updated_at: updatedAt,
    composio_session_id: null,
    project_id: null,
    public: false,
  }
}

async function answer(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(String(input), "https://niro.test")
  const method = init?.method ?? "GET"
  const chatIdInPath = url.pathname.match(/^\/api\/chats\/(.+)$/)?.[1]
  const matches = (chat: ChatRow) =>
    chatIdInPath
      ? chat.id === chatIdInPath
      : ["id", "user_id"].every((column) => {
          const filter = url.searchParams.get(column)
          return !filter || filter === `eq.${chat[column as "id" | "user_id"]}`
        })

  if (method === "GET") {
    await nextRead
    const rows = savedChats.filter(matches)
    if (url.searchParams.get("order") === "updated_at.desc") {
      rows.sort((a, b) =>
        (b.updated_at ?? "").localeCompare(a.updated_at ?? "")
      )
    }
    return respondWithRows(
      init,
      rows.map((chat) => ({
        ...chat,
        messages: [{ count: usedChatIds.has(chat.id) ? 2 : 0 }],
      }))
    )
  }

  const body = init?.body ? JSON.parse(String(init.body)) : undefined
  writes.push({ method, path: url.pathname, body })
  if ((await nextWrite) === "failed") {
    return Response.json({ message: "Not saved" }, { status: 500 })
  }

  if (method === "DELETE") {
    savedChats = savedChats.filter((chat) => !matches(chat))
    return new Response(null, { status: 204 })
  }
  if (method === "POST") {
    const now = new Date().toISOString()
    savedChats.push({ ...chatRow(body.id, body.title, now), ...body })
    return respondWithRows(init, savedChats.slice(-1))
  }
  savedChats = savedChats.map((chat) =>
    matches(chat) ? { ...chat, ...body } : chat
  )
  return respondWithRows(init, savedChats.filter(matches))
}

function holdNextWrite() {
  const { promise, resolve } = Promise.withResolvers<"saved" | "failed">()
  nextWrite = promise
  return resolve
}

/** Keeps the list from loading again, so only undoing a change restores it. */
function holdReads() {
  nextRead = new Promise(() => {})
}

function failReads() {
  backend.fetch.mockImplementation(async () =>
    Response.json({ message: "Offline" }, { status: 500 })
  )
}

function publish(row: Parameters<RowListener>[0]) {
  for (const listener of backend.listeners) (listener as RowListener)(row)
}

function renderChats(userId?: string) {
  return renderHook(() => ({ ...useChats(), queryClient: useQueryClient() }), {
    wrapper: ({ children }) => (
      <TanstackQueryProvider>
        <ChatsProvider userId={userId}>{children}</ChatsProvider>
      </TanstackQueryProvider>
    ),
  })
}

async function renderLoadedChats() {
  const view = renderChats(USER_ID)
  expect(view.result.current.isLoading).toBe(true)
  await waitFor(() => expect(view.result.current.isLoading).toBe(false))
  return view
}

type Chats = ReturnType<typeof renderChats>["result"]
const titles = (chats: Chats) => chats.current.chats.map(({ title }) => title)
const historyTitles = (chats: Chats) =>
  chats.current.history.map(({ title }) => title)

beforeEach(() => {
  savedChats = [
    chatRow(OLD_ID, "Old", "2026-01-01T00:00:00.000Z"),
    chatRow(UNUSED_ID, "Unused", "2026-01-02T00:00:00.000Z"),
    chatRow(RECENT_ID, "Recent", "2026-01-03T00:00:00.000Z"),
    {
      ...chatRow("someone-elses", "Private", "2026-01-04T00:00:00.000Z"),
      user_id: "user-2",
    },
  ]
  usedChatIds = new Set([OLD_ID, RECENT_ID])
  writes = []
  nextWrite = Promise.resolve("saved")
  nextRead = Promise.resolve()
  backend.fetch.mockImplementation(answer)
  vi.stubGlobal("fetch", backend.fetch)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  backend.listeners.clear()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})

it("lists this person's chats by recent activity and keeps unused ones out of history", async () => {
  const { result } = await renderLoadedChats()

  expect(titles(result)).toEqual(["Recent", "Unused", "Old"])
  expect(historyTitles(result)).toEqual(["Recent", "Old"])
})

it("keeps the last list when loading it again fails", async () => {
  const { result } = await renderLoadedChats()
  vi.useFakeTimers()
  failReads()

  await act(async () => {
    const refreshed = result.current.refresh()
    await vi.advanceTimersByTimeAsync(RETRIES_MS)
    await refreshed
  })

  expect(titles(result)).toEqual(["Recent", "Unused", "Old"])
  expect(result.current.isLoading).toBe(false)
  expect(toast).not.toHaveBeenCalled()
})

it("reports a list that never arrived without calling it loaded", async () => {
  vi.useFakeTimers()
  failReads()
  const { result } = renderChats(USER_ID)

  await act(() => vi.advanceTimersByTimeAsync(RETRIES_MS))

  expect(result.current.isLoading).toBe(true)
  expect(toast).toHaveBeenCalledTimes(1)
  expect(toast).toHaveBeenCalledWith(errorNotice)
})

it("keeps loading when a chat changes before the first list arrives", async () => {
  const firstRead = Promise.withResolvers<void>()
  nextRead = firstRead.promise
  const { result } = renderChats(USER_ID)

  await act(async () => {
    publish(chatRow(OLD_ID, "Old", "2026-02-01T00:00:00.000Z"))
    result.current.bumpChat(OLD_ID)
    await new Promise((resolve) => setTimeout(resolve))
  })
  expect(result.current.isLoading).toBe(true)

  firstRead.resolve()
  await waitFor(() => expect(result.current.isLoading).toBe(false))
  expect(titles(result)).toEqual(["Recent", "Unused", "Old"])
})

it("lists a chat created while the first list was still loading", async () => {
  const firstRead = Promise.withResolvers<void>()
  backend.fetch.mockImplementationOnce(async (_input, init) => {
    await firstRead.promise
    return respondWithRows(init, [])
  })
  const { result } = renderChats(USER_ID)

  await act(async () => {
    await result.current.createNewChat({ id: NEW_ID, model: "model-1" })
    firstRead.resolve()
  })

  await waitFor(() => expect(result.current.isLoading).toBe(false))
  expect(titles(result)[0]).toBe("New Chat")
})

it("does nothing for a signed-out visitor", async () => {
  const { result } = renderChats()

  expect(result.current).toMatchObject({
    chats: [],
    history: [],
    isLoading: false,
  })
  await expect(
    result.current.createNewChat({ id: NEW_ID, model: "model-1" })
  ).resolves.toBeUndefined()
  expect(backend.fetch).not.toHaveBeenCalled()
  expect(backend.listeners.size).toBe(0)
})

it("renames right away, moves the chat to the top and saves it", async () => {
  const { result } = await renderLoadedChats()
  const finishSave = holdNextWrite()

  let rename: Promise<void> | undefined
  act(() => {
    rename = result.current.updateTitle(OLD_ID, "Renamed")
  })
  await waitFor(() =>
    expect(titles(result)).toEqual(["Renamed", "Recent", "Unused"])
  )

  await act(async () => {
    finishSave("saved")
    await rename
  })
  expect(savedChats.find(({ id }) => id === OLD_ID)?.title).toBe("Renamed")
  await waitFor(() =>
    expect(titles(result)).toEqual(["Renamed", "Recent", "Unused"])
  )
})

it("puts the old name and order back when a rename fails and leaves the notice to the caller", async () => {
  const { result } = await renderLoadedChats()
  holdReads()
  const finishSave = holdNextWrite()

  let rename: Promise<void> | undefined
  act(() => {
    rename = result.current.updateTitle(OLD_ID, "Renamed")
  })
  await waitFor(() => expect(titles(result)[0]).toBe("Renamed"))
  await act(async () => {
    finishSave("failed")
    await expect(rename).rejects.toBeTruthy()
  })

  await waitFor(() =>
    expect(titles(result)).toEqual(["Recent", "Unused", "Old"])
  )
  expect(toast).not.toHaveBeenCalled()
})

it("undoes a failed rename without bringing back a chat deleted meanwhile", async () => {
  const { result } = await renderLoadedChats()
  holdReads()
  const finishRename = holdNextWrite()

  let rename: Promise<void> | undefined
  act(() => {
    rename = result.current.updateTitle(OLD_ID, "Renamed")
  })
  await waitFor(() => expect(writes).toHaveLength(1))
  nextWrite = Promise.resolve("saved")
  await act(() => result.current.deleteChat(RECENT_ID))
  await act(async () => {
    finishRename("failed")
    await expect(rename).rejects.toBeTruthy()
  })

  await waitFor(() => expect(titles(result)).toEqual(["Unused", "Old"]))
})

it("removes a deleted chat right away but leaves the page only once it's gone", async () => {
  const { result } = await renderLoadedChats()
  const finishDelete = holdNextWrite()
  const leavePage = vi.fn()

  let removal: Promise<void> | undefined
  act(() => {
    removal = result.current.deleteChat(RECENT_ID, RECENT_ID, leavePage)
  })
  await waitFor(() => expect(titles(result)).toEqual(["Unused", "Old"]))
  expect(leavePage).not.toHaveBeenCalled()

  await act(async () => {
    finishDelete("saved")
    await removal
  })
  expect(leavePage).toHaveBeenCalledOnce()
  // The server route also deletes the chat's files.
  expect(writes).toEqual([
    { method: "DELETE", path: `/api/chats/${RECENT_ID}`, body: undefined },
  ])
})

it("stays on the page when a different chat is deleted", async () => {
  const { result } = await renderLoadedChats()
  const leavePage = vi.fn()

  await act(() => result.current.deleteChat(OLD_ID, RECENT_ID, leavePage))

  await waitFor(() => expect(titles(result)).toEqual(["Recent", "Unused"]))
  expect(leavePage).not.toHaveBeenCalled()
})

it("brings a chat back with one notice when deleting it fails", async () => {
  const { result } = await renderLoadedChats()
  holdReads()
  const finishDelete = holdNextWrite()
  const leavePage = vi.fn()

  let removal: Promise<void> | undefined
  act(() => {
    removal = result.current.deleteChat(RECENT_ID, RECENT_ID, leavePage)
  })
  await waitFor(() => expect(titles(result)).toEqual(["Unused", "Old"]))
  await act(async () => {
    finishDelete("failed")
    await expect(removal).rejects.toBeTruthy()
  })

  await waitFor(() =>
    expect(titles(result)).toEqual(["Recent", "Unused", "Old"])
  )
  expect(leavePage).not.toHaveBeenCalled()
  expect(toast).toHaveBeenCalledExactlyOnceWith(errorNotice)
})

it("lists a new chat before it's saved, without adding it to history", async () => {
  const { result } = await renderLoadedChats()
  const finishSave = holdNextWrite()

  let created: ReturnType<typeof result.current.createNewChat> | undefined
  act(() => {
    created = result.current.createNewChat({
      id: NEW_ID,
      model: "model-2",
      projectId: "project-1",
    })
  })
  const newChat = {
    id: NEW_ID,
    title: "New Chat",
    model: "model-2",
    project_id: "project-1",
    user_id: USER_ID,
  }
  await waitFor(() => expect(result.current.chats[0]).toMatchObject(newChat))
  expect(historyTitles(result)).toEqual(["Recent", "Old"])

  await act(async () => {
    finishSave("saved")
    expect(await created).toMatchObject(newChat)
  })
  expect(writes).toEqual([
    { method: "POST", path: "/rest/v1/chats", body: newChat },
  ])
  expect(titles(result)).toEqual(["New Chat", "Recent", "Unused", "Old"])
})

it("removes a new chat that couldn't be saved and leaves the notice to the caller", async () => {
  const { result } = await renderLoadedChats()
  holdReads()
  const finishSave = holdNextWrite()

  let created: ReturnType<typeof result.current.createNewChat> | undefined
  act(() => {
    created = result.current.createNewChat({ id: NEW_ID, model: "model-1" })
  })
  await waitFor(() => expect(titles(result)[0]).toBe("New Chat"))
  await act(async () => {
    finishSave("failed")
    await expect(created).rejects.toBeTruthy()
  })

  await waitFor(() =>
    expect(titles(result)).toEqual(["Recent", "Unused", "Old"])
  )
  expect(toast).not.toHaveBeenCalled()
})

it("changes a chat's model without moving it, then loads the list again", async () => {
  const { result } = await renderLoadedChats()
  savedChats = savedChats.map((chat) =>
    chat.id === RECENT_ID ? { ...chat, title: "Renamed elsewhere" } : chat
  )

  act(() => result.current.updateChatModel(OLD_ID, "model-2"))

  await waitFor(() =>
    expect(savedChats.find(({ id }) => id === OLD_ID)?.model).toBe("model-2")
  )
  expect(writes.map(({ body }) => body)).toEqual([{ model: "model-2" }])
  expect(result.current.chats.at(-1)).toMatchObject({
    id: OLD_ID,
    model: "model-2",
  })
  await waitFor(() =>
    expect(result.current.chats[0].title).toBe("Renamed elsewhere")
  )
})

it("puts the old model back with one notice when a model change fails", async () => {
  const { result } = await renderLoadedChats()
  holdReads()
  const finishSave = holdNextWrite()

  act(() => result.current.updateChatModel(OLD_ID, "model-2"))
  await waitFor(() =>
    expect(result.current.chats.at(-1)?.model).toBe("model-2")
  )
  finishSave("failed")

  await waitFor(() =>
    expect(toast).toHaveBeenCalledExactlyOnceWith(errorNotice)
  )
  await waitFor(() =>
    expect(result.current.chats.at(-1)?.model).toBe("model-1")
  )
})

it("applies live changes to listed chats until it unmounts", async () => {
  const { result, unmount } = await renderLoadedChats()

  act(() => {
    publish({
      ...chatRow(OLD_ID, "Generated title", "2026-02-01T00:00:00.000Z"),
      public: true,
    })
    publish(chatRow(NEW_ID, "Not listed", "2026-02-02T00:00:00.000Z"))
  })

  await waitFor(() =>
    expect(titles(result)).toEqual(["Generated title", "Recent", "Unused"])
  )
  expect(result.current.chats[0].public).toBe(true)
  expect(historyTitles(result)).toEqual(["Generated title", "Recent"])

  unmount()
  expect(backend.listeners.size).toBe(0)
})

it("moves a chat to the top of history after a reply without saving anything", async () => {
  const { result } = await renderLoadedChats()

  act(() => result.current.bumpChat(UNUSED_ID))

  await waitFor(() =>
    expect(historyTitles(result)).toEqual(["Unused", "Recent", "Old"])
  )
  expect(writes).toEqual([])
})

it.each([
  {
    source: "refresh",
    reload: (chats: Chats) => chats.current.refresh(),
  },
  {
    source: "a project being deleted elsewhere",
    reload: (chats: Chats) =>
      chats.current.queryClient.invalidateQueries({ queryKey: ["chats"] }),
  },
])("loads the latest chats after $source", async ({ reload }) => {
  const { result } = await renderLoadedChats()
  savedChats = savedChats.map((chat) => ({ ...chat, public: true }))

  await act(() => reload(result))

  await waitFor(() =>
    expect(result.current.chats.every((chat) => chat.public)).toBe(true)
  )
})

it("clears every chat on reset", async () => {
  const { result } = await renderLoadedChats()

  act(() => result.current.resetChats())

  await waitFor(() => expect(result.current.chats).toEqual([]))
  expect(result.current.history).toEqual([])
  expect(savedChats).toHaveLength(4)
})

it("keeps a first reply in history when an older chat list arrives late", async () => {
  const release = Promise.withResolvers<void>()
  const refreshing = Promise.withResolvers<void>()
  backend.fetch.mockImplementation(async (input, init) => {
    const response = await answer(input, init)
    if (init?.method === "GET" && !usedChatIds.has(NEW_ID)) {
      if (savedChats.some(({ id }) => id === NEW_ID)) refreshing.resolve()
      await release.promise
    }
    return response
  })

  const { result } = renderChats(USER_ID)
  await act(async () => {
    await result.current.createNewChat({ id: NEW_ID, model: "model-1" })
    await refreshing.promise
  })
  usedChatIds.add(NEW_ID)
  await act(async () => {
    result.current.bumpChat(NEW_ID)
    release.resolve()
  })

  await waitFor(() =>
    expect(historyTitles(result)).toEqual(["New Chat", "Recent", "Old"])
  )
})
