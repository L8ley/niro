import { allFeatures } from "@/__tests__/features"
import "@/__tests__/ui-sdk-setup"
import { ChatContainer } from "@/app/components/chat/chat-container"
import { MESSAGE_MAX_LENGTH } from "@/lib/config"
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import type { UIMessage, UIMessageChunk } from "ai"
import { JSDOM } from "jsdom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

type PostedChat = {
  chatId: string
  message: UIMessage
  messageId?: string
  model: string
  trigger: string
}

const mocks = vi.hoisted(() => ({
  bumpChat: vi.fn(),
  chatId: "chat-1" as string | null,
  chats: [] as Array<{ id: string; model: string; project_id: null }>,
  createNewChat: vi.fn(),
  deleteMessage: vi.fn(),
  history: vi.fn(),
  prompt: null as string | null,
  redirect: vi.fn(),
  toast: vi.fn(),
  user: { id: "user-1" } as { id: string } | null,
}))

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
  usePathname: () => "/",
  useSearchParams: () => ({ get: () => mocks.prompt }),
}))
vi.mock("@/lib/toast", () => ({ toast: mocks.toast }))
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }))
vi.mock("@/lib/chat-store/active-chat/provider", () => ({
  useActiveChat: () => ({ chatId: mocks.chatId }),
}))
vi.mock("@/lib/chat-store/chats/provider", () => ({
  useChats: () => ({
    bumpChat: mocks.bumpChat,
    chats: mocks.chats,
    createNewChat: mocks.createNewChat,
    isLoading: false,
    updateChatModel: vi.fn(),
  }),
}))
vi.mock("@/lib/chat-store/messages/load", () => ({
  loadChatMessages: mocks.history,
}))
vi.mock("@/lib/chat-store/messages/api", () => ({
  deleteMessageForChat: mocks.deleteMessage,
}))
vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ user: mocks.user, features: allFeatures }),
}))
vi.mock("@/lib/user-preference-store/provider", () => ({
  useUserPreferences: () => ({
    preferences: {
      memoryEnabled: true,
      promptSuggestions: false,
      showToolInvocations: true,
    },
  }),
}))
vi.mock("@/lib/model-store/provider", () => ({
  useModelCatalog: () => ({
    catalogStatus: "ready",
    models: [{ id: "model-1", name: "Model One", accessible: true }],
    refreshAll: vi.fn(),
  }),
}))
vi.mock("@/app/components/model-selector/base", () => ({
  ModelSelector: () => null,
}))

const encoder = new TextEncoder()

/** Stands in for the chat endpoint, one controllable reply per request. */
function serveReplies() {
  const requests: PostedChat[] = []
  let signal: AbortSignal | null | undefined
  const replies: ReadableStreamDefaultController<Uint8Array>[] = []
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)))
    signal = init.signal
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        replies.push(controller)
        init.signal?.addEventListener("abort", () =>
          controller.error(new DOMException("Aborted", "AbortError"))
        )
      },
    })
    return new Response(body, {
      headers: { "content-type": "text/event-stream" },
    })
  })

  const write = async (...chunks: UIMessageChunk[]) => {
    await waitFor(() => expect(replies.length).toBe(requests.length))
    await act(async () => {
      for (const chunk of chunks) {
        replies
          .at(-1)
          ?.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`))
      }
    })
  }

  return {
    requests,
    isCancelled: () => signal?.aborted ?? false,
    start: (id: string) => write({ type: "start", messageId: id }),
    say: (text: string) =>
      write(
        { type: "text-start", id: "text" },
        { type: "text-delta", id: "text", delta: text }
      ),
    disconnect: async () => {
      await act(async () => replies.at(-1)?.close())
    },
    finish: async () => {
      await write(
        { type: "text-end", id: "text" },
        { type: "finish", finishReason: "stop" }
      )
      await act(async () => replies.at(-1)?.close())
    },
  }
}

const text = (id: string, role: "user" | "assistant", value: string) =>
  ({ id, role, parts: [{ type: "text", text: value }] }) satisfies UIMessage

const savedChat = [
  text("q1", "user", "First question"),
  text("a1", "assistant", "First answer"),
  text("q2", "user", "Second question"),
  text("a2", "assistant", "Second answer"),
]

const messageBox = () =>
  screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Message" })
const conversation = () => within(screen.getByRole("log"))

async function send(value: string) {
  fireEvent.input(messageBox(), { target: { value } })
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Send message" }))
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  const browser = new JSDOM("", { url: "http://localhost" }).window
  vi.stubGlobal("localStorage", browser.localStorage)
  vi.stubGlobal("sessionStorage", browser.sessionStorage)
  window.history.replaceState(null, "", "/")
  mocks.chatId = "chat-1"
  mocks.chats = [{ id: "chat-1", model: "model-1", project_id: null }]
  mocks.prompt = null
  mocks.user = { id: "user-1" }
  mocks.createNewChat.mockImplementation(async ({ id }) => ({ id }))
  mocks.deleteMessage.mockResolvedValue(undefined)
  mocks.history.mockResolvedValue([])
})

afterEach(() => vi.unstubAllGlobals())

it("shows the message at once, waits visibly, then shows the reply", async () => {
  const server = serveReplies()
  render(<ChatContainer initialMessages={savedChat} />)

  await send("Third question")

  expect(messageBox().value).toBe("")
  expect(conversation().getByText("Third question")).toBeTruthy()
  expect(conversation().getByText("Churning")).toBeTruthy()

  await server.start("a3")
  expect(conversation().getByText("Churning")).toBeTruthy()

  await server.say("Third answer")
  expect(await conversation().findByText("Third answer")).toBeTruthy()
  expect(conversation().queryByText("Churning")).toBeNull()

  await server.finish()
  expect(
    await screen.findByRole("button", { name: "Send message" })
  ).toBeTruthy()
  expect(mocks.bumpChat).toHaveBeenCalledWith("chat-1")
  expect(server.requests).toHaveLength(1)
  expect(server.requests[0]).toMatchObject({
    chatId: "chat-1",
    model: "model-1",
    trigger: "submit-message",
    message: {
      role: "user",
      parts: [{ type: "text", text: "Third question" }],
    },
  })
})

it("moves a rejected message out of the conversation until it is discarded", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json({ error: "Couldn't load the chat." }, { status: 503 })
  )
  render(<ChatContainer initialMessages={savedChat} />)

  await send("Third question")

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Couldn't load the chat."
  )
  expect(conversation().queryByText("Third question")).toBeNull()
  expect(screen.getByText("Third question")).toBeTruthy()

  fireEvent.click(screen.getByRole("button", { name: "Discard" }))

  expect(screen.queryByText("Third question")).toBeNull()
  expect(conversation().getByText("Second answer")).toBeTruthy()
  expect(localStorage).toHaveLength(0)
})

it("offers a stopped message again and sends it in place of the first try", async () => {
  const server = serveReplies()
  render(<ChatContainer initialMessages={savedChat} />)
  await send("Third question")
  await server.start("a3")
  await server.say("Half an ans")
  await conversation().findByText("Half an ans")

  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Stop" }))
  )
  expect((await screen.findByRole("alert")).textContent).toBe("Reply stopped.")

  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  )
  await server.start("a4")
  await server.say("Whole answer")
  await server.finish()

  expect(await conversation().findByText("Whole answer")).toBeTruthy()
  expect(conversation().queryByText("Half an ans")).toBeNull()
  expect(screen.getAllByText("Third question")).toHaveLength(1)
  expect(screen.queryByRole("alert")).toBeNull()
  expect(server.requests).toHaveLength(2)
  expect(server.requests[1].message.id).toBe(server.requests[0].message.id)
})

async function editFirstQuestion() {
  fireEvent.click(conversation().getAllByRole("button", { name: "Edit" })[0])
  fireEvent.input(screen.getByRole("textbox", { name: "Edit message" }), {
    target: { value: "Better question" },
  })
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
  )
}

it("replaces everything after an edited message", async () => {
  const server = serveReplies()
  render(<ChatContainer initialMessages={savedChat} />)

  await editFirstQuestion()
  await server.start("a3")
  await server.say("Better answer")
  await server.finish()

  expect(await conversation().findByText("Better answer")).toBeTruthy()
  expect(conversation().getByText("Better question")).toBeTruthy()
  for (const old of ["First question", "First answer", "Second answer"]) {
    expect(conversation().queryByText(old)).toBeNull()
  }
  expect(server.requests[0]).toMatchObject({ messageId: "q1" })
})

it("replaces the last reply when regenerating", async () => {
  const server = serveReplies()
  render(<ChatContainer initialMessages={savedChat} />)

  await act(async () =>
    fireEvent.click(conversation().getByRole("button", { name: "Regenerate" }))
  )
  expect(conversation().queryByText("Second answer")).toBeNull()
  await server.start("a3")
  await server.say("New answer")
  await server.finish()

  expect(await conversation().findByText("New answer")).toBeTruthy()
  expect(conversation().getByText("Second question")).toBeTruthy()
  expect(server.requests[0]).toMatchObject({
    chatId: "chat-1",
    trigger: "regenerate-message",
  })
})

it("restores a message in place if the deletion fails", async () => {
  const deletion = Promise.withResolvers<void>()
  mocks.deleteMessage.mockReturnValueOnce(deletion.promise)
  render(<ChatContainer initialMessages={savedChat} />)

  fireEvent.click(conversation().getAllByRole("button", { name: "Delete" })[0])
  expect(conversation().queryByText("First question")).toBeNull()

  await act(async () => deletion.reject(new Error("Offline")))
  const restored = await conversation().findByText("First question")
  expect(
    restored.compareDocumentPosition(conversation().getByText("First answer")) &
      Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy()
  expect(mocks.deleteMessage).toHaveBeenCalledWith("chat-1", "q1")
  expect(mocks.toast).toHaveBeenCalledWith(
    expect.objectContaining({ status: "error" })
  )
})

it("refuses a message over the length limit and keeps it in the box", async () => {
  const server = serveReplies()
  render(<ChatContainer initialMessages={savedChat} />)
  const long = "a".repeat(MESSAGE_MAX_LENGTH + 1)

  await send(long)

  expect(server.requests).toHaveLength(0)
  expect(messageBox().value).toBe(long)
  expect(mocks.toast).toHaveBeenCalledWith(
    expect.objectContaining({ status: "error" })
  )
})

it("cancels the reply when the page is left and offers the message on return", async () => {
  const server = serveReplies()
  const { unmount } = render(<ChatContainer initialMessages={savedChat} />)
  await send("Third question")
  await server.start("a3")
  await server.say("Half an ans")
  await conversation().findByText("Half an ans")

  unmount()
  await waitFor(() => expect(server.isCancelled()).toBe(true))

  render(<ChatContainer initialMessages={savedChat} />)
  expect((await screen.findByRole("alert")).textContent).toBe("Reply stopped.")
  expect(screen.getByText("Third question")).toBeTruthy()
})

it("asks a signed-out visitor to sign in and keeps their message", async () => {
  mocks.chatId = null
  mocks.chats = []
  mocks.user = null
  const server = serveReplies()
  render(<ChatContainer initialMessages={[]} />)

  await send("Hello there")

  expect(
    await screen.findByRole("dialog", { name: "Sign in to start chatting" })
  ).toBeTruthy()
  expect(server.requests).toHaveLength(0)
  expect(mocks.createNewChat).not.toHaveBeenCalled()
  expect(
    screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "Message",
      hidden: true,
    }).value
  ).toBe("Hello there")
})

it("greets on the home page until the first message is sent", async () => {
  mocks.chatId = null
  mocks.chats = []
  const server = serveReplies()
  render(<ChatContainer initialMessages={[]} />)
  expect(
    screen.getByRole("heading", { level: 1, name: "How can Niro help?" })
  ).toBeTruthy()

  const draft = messageBox()
  const action = screen.getByRole("button", { name: "Send message" })
  await send("Hello there")

  expect(messageBox()).toBe(draft)
  expect(screen.getByRole("button", { name: "Stop" })).toBe(action)
  const [{ id }] = mocks.createNewChat.mock.calls[0]
  expect(window.location.pathname).toBe(`/c/${id}`)
  expect(await conversation().findByText("Hello there")).toBeTruthy()
  await server.start("a1")
  await server.say("Hi!")
  await server.finish()
  expect(screen.getByRole("button", { name: "Send message" })).toBe(action)
})

it("fills the message box from a link and cleans the address", async () => {
  mocks.chatId = null
  mocks.prompt = "Plan a trip"
  window.history.replaceState(null, "", "/?prompt=Plan+a+trip&keep=yes")
  const server = serveReplies()

  render(<ChatContainer initialMessages={[]} />)

  await waitFor(() => expect(messageBox().value).toBe("Plan a trip"))
  expect(window.location.search).toBe("?keep=yes")
  expect(server.requests).toHaveLength(0)
})

it("sends people home from a chat that doesn't exist, but not from an emptied one", () => {
  mocks.chatId = "missing"
  const missing = render(<ChatContainer initialMessages={[]} />)
  expect(mocks.redirect).toHaveBeenCalledWith("/")
  missing.unmount()
  mocks.redirect.mockClear()

  mocks.chatId = "chat-1"
  render(<ChatContainer initialMessages={[]} />)
  expect(mocks.redirect).not.toHaveBeenCalled()
  expect(messageBox()).toBeTruthy()
})

it.each(["pending", "failed"])(
  "keeps an edit open while a send is %s",
  async (state) => {
    const server = serveReplies()
    render(<ChatContainer initialMessages={savedChat} />)
    await send("Third question")
    if (state === "failed") {
      fireEvent.click(screen.getByRole("button", { name: "Stop" }))
      await screen.findByRole("alert")
    }
    await editFirstQuestion()
    const edit = screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "Edit message",
    })
    fireEvent.keyDown(edit, { key: "Enter" })
    expect(edit.value).toBe("Better question")
    expect(server.requests).toHaveLength(1)

    if (state === "failed") {
      fireEvent.click(screen.getByRole("button", { name: "Discard" }))
    } else {
      await server.start("a3")
      await server.say("Third answer")
      await server.finish()
    }
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(server.requests[1]?.messageId).toBe("q1"))
    expect(server.requests[1].message.parts).toEqual([
      { type: "text", text: "Better question" },
    ])
    await server.start("a4")
    await server.say("Better answer")
    await server.finish()
  }
)

it.each(["edit", "regenerate"])(
  "restores the whole conversation when a user stops %s",
  async (action) => {
    const server = serveReplies()
    render(<ChatContainer initialMessages={savedChat} />)
    if (action === "edit") await editFirstQuestion()
    else
      fireEvent.click(
        conversation().getByRole("button", { name: "Regenerate" })
      )
    await waitFor(() => expect(server.requests).toHaveLength(1))
    await server.start("replacement")
    await server.say("Partial answer")
    await conversation().findByText("Partial answer")
    fireEvent.click(screen.getByRole("button", { name: "Stop" }))

    await waitFor(() => {
      const history = conversation()
      expect(history.getByText("First question")).toBeTruthy()
      expect(history.getByText("First answer")).toBeTruthy()
      expect(history.getByText("Second question")).toBeTruthy()
      expect(history.getByText("Second answer")).toBeTruthy()
      expect(history.queryByText("Better question")).toBeNull()
      expect(history.queryByText("Partial answer")).toBeNull()
    })
    expect(mocks.bumpChat).not.toHaveBeenCalled()
  }
)

it("restores the saved replies if editing fails", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json({ error: "Try again" }, { status: 503 })
  )
  render(<ChatContainer initialMessages={savedChat} />)
  await editFirstQuestion()
  expect(await conversation().findByText("Second answer")).toBeTruthy()
  expect(mocks.toast).toHaveBeenCalledWith(
    expect.objectContaining({ status: "error" })
  )
})

it("doesn't replace a reply when the stream ends without a finish event", async () => {
  const server = serveReplies()
  render(<ChatContainer initialMessages={savedChat} />)
  await editFirstQuestion()
  await server.start("replacement")
  await server.say("Partial answer")
  await server.disconnect()
  expect(await conversation().findByText("Second answer")).toBeTruthy()
  expect(mocks.bumpChat).not.toHaveBeenCalled()
})

it("keeps a failed deletion in its own chat after navigation", async () => {
  const deletion = Promise.withResolvers<void>()
  mocks.deleteMessage.mockReturnValueOnce(deletion.promise)
  const view = render(<ChatContainer initialMessages={savedChat} />)
  fireEvent.click(conversation().getAllByRole("button", { name: "Delete" })[0])
  mocks.chatId = "chat-2"
  view.rerender(
    <ChatContainer initialMessages={[text("other", "user", "Other chat")]} />
  )
  await act(async () => deletion.reject(new Error("Offline")))
  expect(conversation().getByText("Other chat")).toBeTruthy()
  expect(conversation().queryByText("First question")).toBeNull()
})

it("keeps a new question available to retry if the reply cuts off", async () => {
  const server = serveReplies()
  render(<ChatContainer initialMessages={savedChat} />)
  await send("Third question")
  await server.start("a3")
  await server.say("Partial answer")
  await server.disconnect()

  expect((await screen.findByRole("alert")).textContent).toContain(
    "interrupted"
  )
  expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy()
  expect(localStorage.getItem("niro:user-1:pending:chat-1")).toContain(
    "Third question"
  )
  expect(mocks.bumpChat).not.toHaveBeenCalled()
})
