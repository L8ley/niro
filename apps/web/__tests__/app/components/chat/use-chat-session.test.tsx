import { useChatSession } from "@/app/components/chat/use-chat-session"
import { act, renderHook } from "@testing-library/react"
import type { UIMessage } from "ai"
import { JSDOM } from "jsdom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const DRAFT_ID = "11111111-1111-4111-8111-111111111111"

const mocks = vi.hoisted(() => ({
  activeChat: { chatId: null as string | null },
  bumpChat: vi.fn(),
  chats: [] as Array<{ id: string; model?: string }>,
  createNewChat: vi.fn(),
  deleteMessageForChat: vi.fn(),
  getDisabledConnectors: vi.fn(),
  getImageGenEnabled: vi.fn(),
  handleModelChange: vi.fn(),
  input: "hello",
  history: vi.fn(),
  messages: [] as UIMessage[],
  preferences: { memoryEnabled: true, promptSuggestions: true },
  regenerate: vi.fn(),
  sendMessage: vi.fn(),
  setInput: vi.fn(),
  setMessages: vi.fn(),
  stop: vi.fn(),
  toast: vi.fn(),
  updateChatModel: vi.fn(),
  user: { id: "user-1" } as { id: string } | null,
  useChat: vi.fn(),
}))

vi.mock("@/lib/hooks/use-chat-draft", () => ({
  useChatDraft: () => ({
    draftValue: mocks.input,
    setDraftValue: mocks.setInput,
  }),
}))
vi.mock("@/app/components/chat/use-model", () => ({
  useModel: () => ({
    selectedModel: "model-1",
    handleModelChange: mocks.handleModelChange,
  }),
}))
vi.mock("@/lib/toast", () => ({ toast: mocks.toast }))
vi.mock("@/lib/chat-store/active-chat/provider", () => ({
  useActiveChat: () => mocks.activeChat,
}))
vi.mock("@/lib/chat-store/chats/provider", () => ({
  useChats: () => ({
    chats: mocks.chats,
    createNewChat: mocks.createNewChat,
    updateChatModel: mocks.updateChatModel,
    bumpChat: mocks.bumpChat,
    isLoading: false,
  }),
}))
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }))
vi.mock("@/lib/chat-store/messages/load", () => ({
  loadChatMessages: mocks.history,
}))
vi.mock("@/lib/chat-store/messages/api", () => ({
  deleteMessageForChat: mocks.deleteMessageForChat,
}))
vi.mock("@/lib/chat-transport", () => ({
  createChatTransport: () => ({}),
}))
vi.mock("@/lib/connectors/client", () => ({
  getDisabledConnectors: mocks.getDisabledConnectors,
}))
vi.mock("@/lib/tools/image-generation-client", () => ({
  getImageGenEnabled: mocks.getImageGenEnabled,
}))
vi.mock("@/lib/user-preference-store/provider", () => ({
  useUserPreferences: () => ({ preferences: mocks.preferences }),
}))
vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ user: mocks.user }),
}))
vi.mock("@ai-sdk/react", () => ({ useChat: mocks.useChat }))
vi.mock("next/navigation", () => ({
  useSearchParams: () => ({ get: () => null }),
}))

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal(
    "localStorage",
    new JSDOM("", { url: "http://localhost" }).window.localStorage
  )
  mocks.activeChat.chatId = null
  mocks.chats = []
  mocks.input = "hello"
  mocks.messages = []
  mocks.preferences = { memoryEnabled: true, promptSuggestions: true }
  mocks.user = { id: "user-1" }
  mocks.createNewChat.mockResolvedValue({ id: DRAFT_ID })
  mocks.deleteMessageForChat.mockResolvedValue(undefined)
  mocks.getDisabledConnectors.mockReturnValue(["slack"])
  mocks.getImageGenEnabled.mockReturnValue(true)
  mocks.useChat.mockImplementation(() => ({
    messages: mocks.messages,
    sendMessage: mocks.sendMessage,
    status: "ready",
    regenerate: mocks.regenerate,
    stop: mocks.stop,
    setMessages: mocks.setMessages,
  }))
  vi.spyOn(crypto, "randomUUID").mockReturnValue(DRAFT_ID)
  vi.spyOn(window.history, "pushState").mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("useChatSession", () => {
  it("requests authentication without creating or sending a Chat", async () => {
    mocks.user = null
    const onAuthRequired = vi.fn()
    const { result } = renderHook(() =>
      useChatSession({ initialMessages: [], onAuthRequired })
    )

    await act(async () => result.current.composer.onSend())

    expect(onAuthRequired).toHaveBeenCalledOnce()
    expect(mocks.createNewChat).not.toHaveBeenCalled()
    expect(mocks.sendMessage).not.toHaveBeenCalled()
  })

  it.each([
    ["regular Chat", undefined],
    ["Project Chat", "project-1"],
  ])(
    "preserves create, upload, navigate, and send ordering for %s",
    async (_name, projectId) => {
      const timeline: string[] = []
      const file = new File(["data"], "note.txt", { type: "text/plain" })
      mocks.createNewChat.mockImplementation(async () => {
        timeline.push("create")
        return { id: DRAFT_ID }
      })
      vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
        timeline.push("upload")
        expect(init.body).toBeInstanceOf(FormData)
        if (init.body instanceof FormData) {
          expect(init.body.get("chatId")).toBe(DRAFT_ID)
          expect(init.body.get("file")).toBe(file)
        }
        return Response.json({
          name: "note.txt",
          url: "https://files.example/note.txt",
          contentType: "text/plain",
        })
      })
      mocks.sendMessage.mockImplementation(() => {
        timeline.push("send")
      })
      const { result } = renderHook(() =>
        useChatSession({ initialMessages: [], projectId })
      )

      act(() => result.current.composer.onFileUpload([file]))
      await act(async () => result.current.composer.onSend())

      expect(mocks.createNewChat).toHaveBeenCalledWith({
        id: DRAFT_ID,
        model: "model-1",
        projectId,
      })
      expect(window.history.pushState).toHaveBeenCalledWith(
        null,
        "",
        `/c/${DRAFT_ID}`
      )
      expect(timeline).toEqual(["create", "upload", "send"])
      expect(mocks.sendMessage).toHaveBeenCalledWith(
        {
          id: DRAFT_ID,
          parts: [
            { type: "text", text: "hello" },
            {
              type: "file",
              url: "https://files.example/note.txt",
              mediaType: "text/plain",
              filename: "note.txt",
            },
          ],
        },
        {
          body: {
            chatId: DRAFT_ID,
            model: "model-1",
            enableSearch: true,
            enableImageGen: true,
            disabledConnectors: ["slack"],
            memoryEnabled: true,
          },
        }
      )
    }
  )

  it("reports a failed chat creation without navigating or sending", async () => {
    mocks.createNewChat.mockRejectedValueOnce(new Error("Write failed"))
    const { result } = renderHook(() => useChatSession({ initialMessages: [] }))
    await act(async () => result.current.composer.onSend())
    expect(mocks.toast).toHaveBeenCalledExactlyOnceWith({
      title: "Failed to create chat",
      status: "error",
    })
    expect(window.history.pushState).not.toHaveBeenCalled()
    expect(mocks.sendMessage).not.toHaveBeenCalled()
  })

  it("does not send when attachment upload fails", async () => {
    const file = new File(["data"], "note.txt", { type: "text/plain" })
    vi.stubGlobal("fetch", async () =>
      Response.json({ error: "Upload failed" }, { status: 500 })
    )
    const { result } = renderHook(() => useChatSession({ initialMessages: [] }))

    act(() => result.current.composer.onFileUpload([file]))
    await act(async () => result.current.composer.onSend())

    expect(mocks.createNewChat).toHaveBeenCalledOnce()
    expect(result.current.composer.files).toEqual([file])
    expect(result.current.composer.uploadFailure?.message).toBe("Upload failed")
    expect(mocks.toast).toHaveBeenCalledWith({
      title: "Upload failed",
      status: "error",
    })
    expect(mocks.sendMessage).not.toHaveBeenCalled()
  })

  it("keeps files added while the previous message uploads", async () => {
    const upload = Promise.withResolvers<Response>()
    const started = Promise.withResolvers<void>()
    vi.stubGlobal("fetch", () => {
      started.resolve()
      return upload.promise
    })
    const { result } = renderHook(() => useChatSession({ initialMessages: [] }))
    const first = new File(["one"], "one.txt")
    const second = new File(["two"], "two.txt")
    act(() => result.current.composer.onFileUpload([first]))

    let sent: Promise<void>
    await act(async () => {
      sent = result.current.composer.onSend()
      await started.promise
    })
    act(() => result.current.composer.onFileUpload([second]))
    await act(async () => {
      upload.resolve(
        Response.json({
          url: "https://files.example/one.txt",
          contentType: "text/plain",
          name: first.name,
        })
      )
      await sent
    })

    expect(mocks.sendMessage).toHaveBeenCalledOnce()
    expect(result.current.composer.files.map((file) => file.name)).toEqual([
      second.name,
    ])
  })

  it("edits, regenerates, and deletes through the Active Chat", async () => {
    mocks.activeChat.chatId = "chat-1"
    mocks.chats = [{ id: "chat-1", model: "model-1" }]
    mocks.messages = [
      {
        id: "message-1",
        role: "user",
        parts: [{ type: "text", text: "before" }],
      },
    ]
    const { result } = renderHook(() =>
      useChatSession({ initialMessages: mocks.messages })
    )

    await act(async () =>
      result.current.conversation.onEdit("message-1", "after")
    )
    await act(async () => result.current.conversation.onReload())
    act(() => result.current.conversation.onDelete("message-1"))

    const body = {
      chatId: "chat-1",
      model: "model-1",
      enableSearch: true,
      enableImageGen: true,
      disabledConnectors: ["slack"],
      memoryEnabled: true,
    }
    expect(mocks.sendMessage).toHaveBeenCalledWith(
      {
        messageId: "message-1",
        parts: [{ type: "text", text: "after" }],
      },
      { body }
    )
    expect(mocks.regenerate).toHaveBeenCalledWith({ body })
    expect(mocks.deleteMessageForChat).toHaveBeenCalledWith(
      "chat-1",
      "message-1"
    )
    const update = mocks.setMessages.mock.calls[0][0]
    expect(update(mocks.messages)).toEqual([])
  })
})

it("blocks overlapping attempts and restores the same failed turn after reopening", async () => {
  mocks.activeChat.chatId = "chat-1"
  const sent = Promise.withResolvers<void>()
  mocks.sendMessage.mockReturnValueOnce(sent.promise)
  const render = () => renderHook(() => useChatSession({ initialMessages: [] }))
  const view = render()
  await act(async () => {
    const first = view.result.current.composer.onSend()
    const next = view.result.current.composer.onSend()
    sent.resolve()
    await Promise.all([first, next])
  })
  expect(mocks.sendMessage).toHaveBeenCalledOnce()
  act(() =>
    mocks.useChat.mock.lastCall?.[0].onError(
      new Error('{"error":"Could not load chat","code":"REQUEST_ERROR"}')
    )
  )
  expect(view.result.current.composer.recovery?.failure?.message).toBe(
    "Could not load chat"
  )
  view.unmount()
  const reopened = render()
  expect(
    reopened.result.current.composer.recovery?.failure?.turn
  ).toMatchObject({ id: DRAFT_ID, text: "hello" })
})

it("recovers a turn saved after a disconnect without sending it twice", async () => {
  mocks.activeChat.chatId = "chat-1"
  const { result } = renderHook(() => useChatSession({ initialMessages: [] }))
  await act(async () => result.current.composer.onSend())
  act(() =>
    mocks.useChat.mock.lastCall?.[0].onError(new TypeError("Failed to fetch"))
  )
  const recovery = result.current.composer.recovery
  if (!recovery) throw new Error("Missing retry")
  const saved = [
    {
      id: recovery.failure.turn.id,
      role: "user",
      parts: [{ type: "text", text: "hello" }],
    },
    { id: "reply", role: "assistant", parts: [{ type: "text", text: "Hi" }] },
  ]
  mocks.history.mockResolvedValueOnce(saved)
  await act(async () => recovery.onRetry(recovery.failure.turn))
  expect(mocks.setMessages).toHaveBeenCalledWith(saved)
  expect(mocks.sendMessage).toHaveBeenCalledOnce()
  expect(result.current.composer.recovery).toBeUndefined()
})

it("replaces the pending message when retrying and clears an old quota error", async () => {
  mocks.activeChat.chatId = "chat-1"
  const { result, rerender } = renderHook(() =>
    useChatSession({ initialMessages: [] })
  )
  await act(async () => result.current.composer.onSend())
  act(() =>
    mocks.useChat.mock.lastCall?.[0].onError(
      new Error(
        JSON.stringify({
          error: "Daily message limit reached.",
          code: "DAILY_LIMIT_REACHED",
          resetAt: "2026-12-12T00:00:00.000Z",
        })
      )
    )
  )
  mocks.messages = [
    { id: DRAFT_ID, role: "user", parts: [{ type: "text", text: "hello" }] },
  ]
  rerender()
  const recovery = result.current.composer.recovery
  if (!recovery) throw new Error("Missing retry")
  expect(recovery.failure.limit).toBeDefined()
  mocks.history.mockRejectedValueOnce(
    new Error("Unable to check saved messages")
  )
  await act(async () => recovery.onRetry(recovery.failure.turn))
  expect(mocks.sendMessage).toHaveBeenCalledOnce()
  expect(result.current.composer.recovery?.failure.limit).toBeUndefined()
  expect(result.current.composer.recovery?.failure.message).toBe(
    "Unable to check saved messages"
  )
  mocks.history.mockResolvedValueOnce([])
  await act(async () =>
    recovery.onRetry({ ...recovery.failure.turn, text: "updated" })
  )
  expect(mocks.sendMessage).toHaveBeenLastCalledWith(
    {
      messageId: recovery.failure.turn.id,
      parts: [{ type: "text", text: "updated" }],
    },
    expect.objectContaining({
      body: expect.objectContaining({ chatId: "chat-1" }),
    })
  )
  act(() =>
    mocks.useChat.mock.lastCall?.[0].onError(new Error("Connection lost"))
  )
  expect(result.current.composer.recovery?.failure).toEqual({
    message: "Connection lost",
    turn: { ...recovery.failure.turn, text: "updated" },
  })
})

it("offers the message again after stopping the reply", async () => {
  mocks.activeChat.chatId = "chat-1"
  const { result } = renderHook(() => useChatSession({ initialMessages: [] }))
  await act(async () => result.current.composer.onSend())

  act(() =>
    mocks.useChat.mock.lastCall?.[0].onFinish({
      isAbort: true,
      isError: false,
      isDisconnect: false,
    })
  )

  expect(result.current.composer.recovery?.failure.message).toBe(
    "Reply stopped."
  )
  expect(Object.keys(localStorage)).toHaveLength(1)
})

it("does not remove the next draft when a late reply finishes", async () => {
  mocks.activeChat.chatId = "chat-1"
  const { result, rerender } = renderHook(() =>
    useChatSession({ initialMessages: [] })
  )
  await act(async () => result.current.composer.onSend())
  mocks.input = "Next thought"
  rerender()
  act(() =>
    mocks.useChat.mock.lastCall?.[0].onFinish({
      isAbort: false,
      finishReason: "stop",
      isError: false,
      isDisconnect: false,
    })
  )
  expect(mocks.setInput).toHaveBeenCalledExactlyOnceWith("")
  expect(result.current.composer.value).toBe("Next thought")
  expect(Object.keys(localStorage)).toEqual([])
})
