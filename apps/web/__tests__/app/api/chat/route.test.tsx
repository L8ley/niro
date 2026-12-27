import { Blob as NodeBlob } from "node:buffer"
import { POST } from "@/app/api/chat/route"
import { ToolInvocation } from "@/app/components/chat/tool-invocation"
import { UsageLimitError } from "@/lib/api"
import { authenticateRequest } from "@/lib/auth/authenticate-request"
import { createChatTransport } from "@/lib/chat-transport"
import { consumeDailyUsage } from "@/lib/usage"
import type {
  LanguageModelV3,
  LanguageModelV3StreamPart,
} from "@ai-sdk/provider"
import { addMemories, retrieveMemories } from "@mem0/vercel-ai-provider"
import type { Database } from "@niro/shared/database.types"
import { createClient } from "@supabase/supabase-js"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { APICallError, readUIMessageStream, type UIMessage } from "ai"
import { MockLanguageModelV3, simulateReadableStream } from "ai/test"
import { after } from "next/server"
import { afterEach, expect, it, vi } from "vitest"

const savePath = "/rest/v1/rpc/save_chat_messages"
const modelId = "openrouter:test/model"
const supabaseUrl = "https://project.supabase.test"
const doStream = vi.hoisted(() => vi.fn<LanguageModelV3["doStream"]>())

vi.mock("server-only", () => ({}))
vi.mock("next/server", () => ({ after: vi.fn() }))
vi.mock("@/lib/auth/authenticate-request", () => ({
  authenticateRequest: vi.fn(),
}))
vi.mock("@/lib/models", () => ({
  getModelInfo: async () => ({ id: modelId, tools: true }),
}))
vi.mock("@/app/api/chat/api", () => ({
  authorizeChat: async () => ({ apiKey: null, quota: "message" }),
}))
vi.mock("@/lib/usage", () => ({
  consumeDailyUsage: vi.fn(),
}))
vi.mock("@openrouter/ai-sdk-provider", () => ({
  createOpenRouter: () => ({
    chat: () =>
      new MockLanguageModelV3({
        doStream,
        supportedUrls: { "*/*": [/^https:/] },
      }),
  }),
}))
vi.mock("@mem0/vercel-ai-provider", () => ({
  addMemories: vi.fn(),
  retrieveMemories: vi.fn(),
}))

afterEach(() => {
  cleanup()
  doStream.mockReset()
  vi.mocked(addMemories).mockReset()
  vi.mocked(retrieveMemories).mockReset()
  vi.mocked(consumeDailyUsage).mockReset()
  vi.mocked(after).mockReset()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const finish = {
  type: "finish",
  finishReason: { unified: "stop", raw: undefined },
  usage: {
    inputTokens: {
      total: 1,
      noCache: 1,
      cacheRead: undefined,
      cacheWrite: undefined,
    },
    outputTokens: { total: 1, text: 1, reasoning: undefined },
  },
} satisfies LanguageModelV3StreamPart

function mockSupabase({
  historyReadFails = false,
  attachments = [],
  projectFetch,
  storageFetch,
}: {
  historyReadFails?: boolean
  attachments?: Pick<
    Database["public"]["Tables"]["chat_attachments"]["Row"],
    "file_url" | "file_name" | "file_type"
  >[]
  projectFetch?: (
    url: URL,
    init?: RequestInit
  ) => Response | undefined | Promise<Response | undefined>
  storageFetch?: (path: string, init?: RequestInit) => Response | undefined
} = {}) {
  const messageRequests = vi.fn<(method: string) => void>()
  const supabase = createClient<Database>(supabaseUrl, "test-key", {
    accessToken: async () => "user-token",
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input))
        const projectResponse = await projectFetch?.(url, init)
        if (projectResponse) return projectResponse
        const { pathname, searchParams } = url
        if (pathname.startsWith("/storage/v1/")) {
          const stored = storageFetch?.(
            pathname.slice("/storage/v1".length),
            init
          )
          if (stored) return stored
        }
        if (pathname === "/rest/v1/chats") {
          return Response.json({
            composio_session_id: null,
            title: "Existing chat",
          })
        }
        if (pathname === "/rest/v1/messages" || pathname === savePath) {
          const method = init?.method ?? "GET"
          messageRequests(method)
          if (method !== "GET") return new Response(null, { status: 204 })
          if (historyReadFails) {
            return Response.json(
              { message: "Database unavailable" },
              { status: 500 }
            )
          }
          return Response.json([])
        }
        if (pathname === "/rest/v1/chat_attachments") {
          if (
            searchParams.get("chat_id") !== "eq.chat-1" ||
            searchParams.get("user_id") !== "eq.user-1"
          ) {
            throw new Error(
              "Attachment lookup was not scoped to this chat and user"
            )
          }
          return Response.json(attachments)
        }
        throw new Error(`Unexpected Supabase request: ${pathname}`)
      },
    },
  })
  vi.mocked(authenticateRequest).mockResolvedValue({
    userId: "user-1",
    supabase,
  })
  return messageRequests
}

function submitProjectChat(
  chatId: string,
  projectId = "project-1",
  memoryEnabled = false
) {
  return POST(
    new Request("https://niro.test/api/chat", {
      method: "POST",
      body: JSON.stringify({
        chatId,
        model: modelId,
        trigger: "submit-message",
        message: {
          id: "project-question",
          role: "user",
          parts: [{ type: "text", text: "Summarize the project" }],
        },
        enableImageGen: false,
        memoryEnabled,
        projectId,
        instructions: "Forged project instructions",
        files: [{ name: "forged.txt", content: "Forged project file" }],
      }),
    })
  )
}

const projectFileContents = "city,population\nMontréal,1762949\n"
const projectNotes = "Confirm project totals with Finance."
const projectPdf = "%PDF-1.7\n%%EOF\n"
const projectFiles = [
  {
    id: "text-file",
    name: "notes.txt",
    media_type: "text/plain",
    bytes: projectNotes,
  },
  {
    id: "csv-file",
    name: "reference.csv",
    media_type: "text/csv",
    bytes: projectFileContents,
  },
  {
    id: "pdf-file",
    name: "brief.pdf",
    media_type: "application/pdf",
    bytes: projectPdf,
  },
].map(({ bytes, ...file }) => ({
  ...file,
  content: "\\x" + Buffer.from(bytes).toString("hex"),
  size_bytes: Buffer.byteLength(bytes),
}))

function mockProjectChats({
  projectLookupFails = false,
}: { projectLookupFails?: boolean } = {}) {
  const projects = new Map([
    [
      "project-1",
      { instructions: "Answer with numbered sections.", files: projectFiles },
    ],
    ["project-2", { instructions: "Answer in one sentence.", files: [] }],
  ])
  const chats = new Map([
    ["chat-1", { project_id: "project-1", public: false }],
    ["chat-2", { project_id: "project-1", public: false }],
    ["other-chat", { project_id: "project-2", public: false }],
    ["standalone-chat", { project_id: null, public: false }],
    ["public-chat", { project_id: "project-1", public: true }],
    [
      "unowned-chat",
      { project_id: "project-1", public: true, user_id: "user-2" },
    ],
  ])
  const fileReads: string[] = []
  const messageWrites: string[] = []
  mockSupabase({
    projectFetch: ({ pathname, searchParams }, init) => {
      const id = searchParams.get("id")?.slice(3)
      if (pathname === "/rest/v1/chats") {
        const chat = id && chats.get(id)
        if (!chat) return Response.json([])
        if (searchParams.get("select") === "title") {
          return Response.json({ title: "Existing chat" })
        }
        if (searchParams.get("user_id") !== `eq.${chat.user_id ?? "user-1"}`) {
          return Response.json([])
        }
        return Response.json([{ ...chat, composio_session_id: null }])
      }
      if (pathname === "/rest/v1/projects") {
        if (projectLookupFails) {
          return Response.json(
            { message: "Project database unavailable" },
            { status: 500 }
          )
        }
        const project = id && projects.get(id)
        if (searchParams.get("user_id") !== "eq.user-1")
          return Response.json([])
        return Response.json(
          project ? [{ id, instructions: project.instructions }] : []
        )
      }
      if (pathname === "/rest/v1/project_files") {
        const projectId = searchParams.get("project_id")?.slice(3)
        if (!projectId) throw new Error("Project file read was not scoped")
        fileReads.push(projectId)
        return Response.json(projects.get(projectId)?.files ?? [])
      }
      if (
        pathname === savePath &&
        init?.method === "POST" &&
        typeof init.body === "string"
      ) {
        messageWrites.push(init.body)
      }
    },
  })
  vi.stubEnv("COMPOSIO_API_KEY", "")
  vi.spyOn(console, "error").mockImplementation(() => {})
  doStream.mockImplementation(async () => ({
    stream: simulateReadableStream({ chunks: [finish] }),
  }))
  return { projects, fileReads, messageWrites }
}

it("keeps project chats out of user memory while standalone chats can use it", async () => {
  mockProjectChats()
  vi.stubEnv("MEM0_API_KEY", "test-key")
  const rememberedDetail = "The user prefers concise answers."
  vi.mocked(retrieveMemories).mockResolvedValue(rememberedDetail)
  vi.mocked(addMemories).mockResolvedValue(undefined)
  const deferredTasks: Array<() => unknown> = []
  vi.mocked(after).mockImplementation((task) => {
    if (typeof task === "function") deferredTasks.push(task)
  })

  const project = await submitProjectChat("chat-1", "project-1", true)
  expect(project.status).toBe(200)
  await project.text()
  await Promise.all(deferredTasks.splice(0).map((task) => task()))

  expect(retrieveMemories).not.toHaveBeenCalled()
  expect(addMemories).not.toHaveBeenCalled()
  expect(JSON.stringify(doStream.mock.calls[0]?.[0].prompt)).not.toContain(
    rememberedDetail
  )

  const standalone = await submitProjectChat(
    "standalone-chat",
    "project-1",
    true
  )
  expect(standalone.status).toBe(200)
  await standalone.text()
  await Promise.all(deferredTasks.map((task) => task()))

  expect(retrieveMemories).toHaveBeenCalledExactlyOnceWith(
    "Summarize the project",
    { user_id: "user-1" }
  )
  expect(addMemories).toHaveBeenCalledExactlyOnceWith(
    expect.arrayContaining([expect.objectContaining({ role: "user" })]),
    { user_id: "user-1" }
  )
  expect(JSON.stringify(doStream.mock.calls[1]?.[0].prompt)).toContain(
    rememberedDetail
  )
})

it("uses the latest project instructions and private files in both project chats", async () => {
  const { projects, fileReads, messageWrites } = mockProjectChats()
  const deferredTasks: Array<() => unknown> = []
  vi.mocked(after).mockImplementation((task) => {
    if (typeof task === "function") deferredTasks.push(task)
  })

  const first = await submitProjectChat("chat-1", "project-2")
  expect(first.status).toBe(200)
  expect(await first.text()).not.toContain(projectFileContents)
  projects.set("project-1", {
    instructions: "Answer in French.",
    files: projectFiles,
  })
  const second = await submitProjectChat("chat-2", "project-2")
  expect(second.status).toBe(200)
  expect(await second.text()).not.toContain(projectFileContents)
  await Promise.all(deferredTasks.map((task) => task()))

  expect(doStream).toHaveBeenCalledTimes(2)
  for (const [index, instructions] of [
    "Answer with numbered sections.",
    "Answer in French.",
  ].entries()) {
    const prompt = doStream.mock.calls[index]?.[0].prompt ?? []
    expect
      .soft(prompt.find(({ role }) => role === "system")?.content)
      .toContain(instructions)
    const parts = prompt.flatMap((message) =>
      message.role === "user" ? message.content : []
    )
    expect.soft(parts).toContainEqual(
      expect.objectContaining({
        type: "text",
        text: expect.stringContaining(projectFileContents),
      })
    )
    expect.soft(parts).toContainEqual(
      expect.objectContaining({
        type: "text",
        text: expect.stringContaining(projectNotes),
      })
    )
    const pdf = parts
      .filter((part) => part.type === "file")
      .find((part) => part.mediaType === "application/pdf")
    expect.soft(pdf?.filename).toBe("brief.pdf")
    expect
      .soft(ArrayBuffer.isView(pdf?.data) && new TextDecoder().decode(pdf.data))
      .toBe(projectPdf)
    expect(JSON.stringify(prompt)).not.toMatch(
      /Forged project|Answer in one sentence/
    )
  }
  expect(fileReads).toEqual(["project-1", "project-1"])
  expect(messageWrites).toHaveLength(2)
  for (const write of messageWrites) {
    expect(JSON.parse(write).p_messages).toContainEqual(
      expect.objectContaining({
        message_id: "project-question",
        parts: [{ type: "text", text: "Summarize the project" }],
      })
    )
    expect(write).not.toMatch(
      /Montréal|Confirm project totals|reference\.csv|brief\.pdf|Answer with numbered sections|Answer in French/
    )
  }
})

it("keeps private project inputs out of provider error messages and logs", async () => {
  mockProjectChats()
  doStream.mockRejectedValueOnce(
    new APICallError({
      message: "Provider echoed " + projectFileContents,
      requestBodyValues: { input: projectFileContents },
      url: "https://openrouter.test/api/v1/chat/completions",
      statusCode: 400,
    })
  )

  const response = await submitProjectChat("chat-1")
  const stream = await response.text()

  expect.soft(stream).toContain("Please try again")
  expect.soft(stream).not.toContain("Provider echoed")
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(
    JSON.stringify(projectFileContents).slice(1, -1)
  )
})

it.each([
  { chatId: "standalone-chat", expectedFileReads: [] },
  { chatId: "other-chat", expectedFileReads: ["project-2"] },
])(
  "uses the persisted project for $chatId despite a different request project",
  async ({ chatId, expectedFileReads }) => {
    const { fileReads } = mockProjectChats()
    const response = await submitProjectChat(chatId)
    expect(response.status).toBe(200)
    await response.text()

    const prompt = JSON.stringify(doStream.mock.calls[0]?.[0].prompt)
    expect(prompt).not.toMatch(
      /Forged project|numbered sections|Montréal|Confirm project totals|reference\.csv|brief\.pdf/
    )
    if (chatId === "other-chat")
      expect(prompt).toContain("Answer in one sentence.")
    expect(fileReads).toEqual(expectedFileReads)
  }
)

it.each([
  { chatId: "missing-chat", status: 404 },
  { chatId: "unowned-chat", status: 404 },
  { chatId: "chat-1", projectLookupFails: true, status: 503 },
  { chatId: "public-chat", status: 409 },
])(
  "rejects $chatId with $status before calling the model",
  async ({ chatId, projectLookupFails, status }) => {
    mockProjectChats({ projectLookupFails })
    const response = await submitProjectChat(chatId)
    await response.text()

    expect(response.status).toBe(status)
    expect(doStream).not.toHaveBeenCalled()
  }
)

it("rejects an unavailable server history and leaves stored messages alone", async () => {
  vi.stubEnv("COMPOSIO_API_KEY", "")
  vi.spyOn(console, "error").mockImplementation(() => {})
  const messageRequests = mockSupabase({ historyReadFails: true })
  const deferredTasks: Array<() => unknown> = []
  vi.mocked(after).mockImplementation((task) => {
    if (typeof task === "function") deferredTasks.push(task)
  })
  doStream.mockImplementation(async () => ({
    stream: simulateReadableStream({ chunks: [finish] }),
  }))

  const response = await POST(
    new Request("https://niro.test/api/chat", {
      method: "POST",
      body: JSON.stringify({
        chatId: "chat-1",
        model: modelId,
        trigger: "submit-message",
        message: {
          id: "user-message",
          role: "user",
          parts: [{ type: "text", text: "Follow up" }],
        },
        enableImageGen: false,
      }),
    })
  )
  const body = await response.text()
  await Promise.all(deferredTasks.map((task) => task()))

  expect.soft(response.status).toBe(503)
  expect.soft(body).toMatch(/try again/i)
  expect.soft(doStream).not.toHaveBeenCalled()
  expect.soft(consumeDailyUsage).not.toHaveBeenCalled()
  expect(messageRequests.mock.calls).toEqual([["GET"]])
})

it("stops before streaming when another message takes the last slot", async () => {
  vi.stubEnv("COMPOSIO_API_KEY", "")
  vi.spyOn(console, "error").mockImplementation(() => {})
  mockSupabase()
  vi.mocked(consumeDailyUsage).mockRejectedValueOnce(
    new UsageLimitError("Daily message limit reached.")
  )
  const response = await POST(
    new Request("https://niro.test/api/chat", {
      method: "POST",
      body: JSON.stringify({
        chatId: "chat-1",
        model: modelId,
        message: {
          id: "user-message",
          role: "user",
          parts: [{ type: "text", text: "Hi" }],
        },
      }),
    })
  )

  expect(response.status).toBe(403)
  expect(await response.json()).toMatchObject({ code: "DAILY_LIMIT_REACHED" })
  expect(doStream).not.toHaveBeenCalled()
})

const submittedMessage = {
  id: "user-message",
  role: "user",
  parts: [{ type: "text", text: "Follow up" }],
}

it.each([
  ["malformed JSON", "{"],
  ["null body", "null"],
  ["array body", "[]"],
  ["missing conversation", { message: undefined }],
  ["blank chat ID", { chatId: " " }],
  ["missing model", { model: undefined }],
  ["non-string model", { model: 123 }],
  ["unknown trigger", { trigger: "resume-stream" }],
  ["blank message ID", { messageId: "" }],
  [
    "mismatched edit ID",
    { trigger: "submit-message", messageId: "other-message" },
  ],
  ["non-boolean search flag", { enableSearch: "false" }],
  ["non-boolean image flag", { enableImageGen: 1 }],
  ["null memory flag", { memoryEnabled: null }],
  ["invalid connector opt-outs", { disabledConnectors: [1] }],
  ["null message", { message: null }],
  ["blank incoming ID", { message: { ...submittedMessage, id: "" } }],
  ["invalid message role", { message: { ...submittedMessage, role: "data" } }],
  ["invalid part", { message: { ...submittedMessage, parts: [null] } }],
  ["invalid parts array", { message: { ...submittedMessage, parts: {} } }],
])("returns 400 before reading history for %s", async (_name, body) => {
  vi.stubEnv("COMPOSIO_API_KEY", "")
  const messageRequests = mockSupabase()
  const response = await POST(
    new Request("https://niro.test/api/chat", {
      method: "POST",
      body:
        typeof body === "string"
          ? body
          : JSON.stringify({
              chatId: "chat-1",
              model: modelId,
              message: submittedMessage,
              ...body,
            }),
    })
  )

  expect.soft(response.status).toBe(400)
  await expect
    .soft(response.json())
    .resolves.toMatchObject({ error: expect.any(String) })
  expect.soft(messageRequests).not.toHaveBeenCalled()
  expect(doStream).not.toHaveBeenCalled()
})

it("loads server history alongside the chat when regenerating without an incoming message", async () => {
  vi.stubEnv("COMPOSIO_API_KEY", "")
  const historyRequested = Promise.withResolvers<void>()
  const historyReads = vi.fn()
  mockSupabase({
    projectFetch: async ({ pathname }, init) => {
      if (pathname === "/rest/v1/chats") {
        await historyRequested.promise
        return Response.json({ composio_session_id: null })
      }
      if (pathname === "/rest/v1/messages" && init?.method === "GET") {
        historyReads()
        historyRequested.resolve()
        return Response.json([
          { message_id: "first", role: "user", content: "First question" },
          { message_id: "answer", role: "assistant", content: "Old answer" },
        ])
      }
    },
  })
  doStream.mockImplementation(async () => ({
    stream: simulateReadableStream({ chunks: [finish] }),
  }))

  const response = await POST(
    new Request("https://niro.test/api/chat", {
      method: "POST",
      body: JSON.stringify({
        chatId: "chat-1",
        model: modelId,
        trigger: "regenerate-message",
        messageId: "answer",
      }),
    })
  )
  await response.text()

  expect(response.status).toBe(200)
  expect(
    doStream.mock.calls[0]?.[0].prompt.filter(({ role }) => role !== "system")
  ).toEqual([
    { role: "user", content: [{ type: "text", text: "First question" }] },
  ])
  expect(historyReads).toHaveBeenCalledTimes(1)
})

const storedFileUrl = (name: string) =>
  `${supabaseUrl}/storage/v1/object/public/chat-attachments/uploads/${name}`

function sendFile(
  file: { url: string; mediaType: string },
  enableImageGen = false
) {
  doStream.mockImplementation(async () => ({
    stream: simulateReadableStream({ chunks: [finish] }),
  }))
  return POST(
    new Request("https://niro.test/api/chat", {
      method: "POST",
      body: JSON.stringify({
        chatId: "chat-1",
        model: modelId,
        trigger: "submit-message",
        message: {
          id: "user-message",
          role: "user",
          parts: [
            { type: "text", text: "Summarize this file" },
            { type: "file", filename: "client-name", ...file },
          ],
        },
        enableImageGen,
      }),
    })
  )
}

const sentToModel = () =>
  doStream.mock.calls[0]?.[0].prompt.find(({ role }) => role === "user")
    ?.content

it("inlines a CSV attachment read as its owner", async () => {
  vi.stubEnv("COMPOSIO_API_KEY", "")
  // Node 24 builds response blobs from the global, and jsdom's Blob has no arrayBuffer.
  vi.stubGlobal("Blob", NodeBlob)
  const csv = "city,population\nMontréal,1762949\n"
  const fileUrl = storedFileUrl("report.csv")
  mockSupabase({
    attachments: [
      { file_url: fileUrl, file_name: "report.csv", file_type: "text/csv" },
    ],
    storageFetch: (path) =>
      path === "/object/chat-attachments/uploads/report.csv"
        ? new Response(csv)
        : undefined,
  })

  const response = await sendFile({ url: fileUrl, mediaType: "text/csv" })
  await response.text()

  expect(response.status).toBe(200)
  expect(sentToModel()).toEqual([
    { type: "text", text: "Summarize this file" },
    { type: "text", text: expect.stringContaining(`report.csv\n${csv}`) },
  ])
})

const signFiles = (path: string, init?: RequestInit) =>
  path === "/object/sign/chat-attachments"
    ? Response.json(
        JSON.parse(String(init?.body)).paths.map((name: string) => ({
          path: name,
          signedURL: `/object/sign/chat-attachments/${name}?token=temporary`,
          error: null,
        }))
      )
    : undefined

it.each([
  { name: "photo.png", mediaType: "image/png" },
  { name: "brief.pdf", mediaType: "application/pdf" },
])("gives the model a temporary link to $name", async ({ name, mediaType }) => {
  vi.stubEnv("COMPOSIO_API_KEY", "")
  mockSupabase({ storageFetch: signFiles })

  const response = await sendFile({ url: storedFileUrl(name), mediaType })
  await response.text()

  expect(response.status).toBe(200)
  expect(sentToModel()).toContainEqual(
    expect.objectContaining({
      type: "file",
      mediaType,
      data: new URL(
        `${supabaseUrl}/storage/v1/object/sign/chat-attachments/uploads/${name}?token=temporary`
      ),
    })
  )
})

it("keeps the saved image URL so the model can ask to edit it", async () => {
  vi.stubEnv("COMPOSIO_API_KEY", "")
  vi.stubEnv("OPENAI_API_KEY", "test-key")
  mockSupabase({ storageFetch: signFiles })
  const fileUrl = storedFileUrl("photo.png")

  const response = await sendFile(
    { url: fileUrl, mediaType: "image/png" },
    true
  )
  await response.text()

  expect(sentToModel()).toContainEqual({
    type: "text",
    text: `[Attached image URL: ${fileUrl}]`,
  })
})

it("doesn't send a message whose image belongs to someone else", async () => {
  vi.stubEnv("COMPOSIO_API_KEY", "")
  vi.spyOn(console, "error").mockImplementation(() => {})
  mockSupabase({
    storageFetch: () =>
      Response.json([
        { path: "uploads/photo.png", signedURL: null, error: "Not found" },
      ]),
  })

  const response = await sendFile({
    url: storedFileUrl("photo.png"),
    mediaType: "image/png",
  })

  expect(response.status).toBe(500)
  expect(doStream).not.toHaveBeenCalled()
})

it.each([
  {
    case: "another chat's file",
    url: storedFileUrl("report.csv"),
    isRecorded: false,
  },
  {
    case: "a recorded path that leaves the bucket",
    url: storedFileUrl(
      encodeURIComponent("../../../../rest/v1/chats?select=title")
    ),
    isRecorded: true,
  },
  {
    case: "a recorded file on another site",
    url: "https://example.org/report.csv",
    isRecorded: true,
  },
])("rejects $case", async ({ url, isRecorded }) => {
  vi.stubEnv("COMPOSIO_API_KEY", "")
  vi.spyOn(console, "error").mockImplementation(() => {})
  const storage = vi.fn(() => new Response("private data"))
  vi.stubGlobal("fetch", storage)
  mockSupabase({
    attachments: isRecorded
      ? [{ file_url: url, file_name: "report.csv", file_type: "text/csv" }]
      : [],
    storageFetch: storage,
  })

  const response = await sendFile({ url, mediaType: "text/csv" })

  expect(response.status).toBe(400)
  expect(storage).not.toHaveBeenCalled()
  expect(doStream).not.toHaveBeenCalled()
})

it("keeps the intended error text when a chat tool fails", async () => {
  const messageRequests = mockSupabase()
  vi.stubEnv("COMPOSIO_API_KEY", "")
  vi.stubEnv("EXA_API_KEY", "test-key")
  vi.spyOn(console, "error").mockImplementation(() => {})
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === "/api/chat")
      return POST(new Request(`http://localhost${url}`, init))
    if (url === "https://api.exa.ai/search") {
      return new Response("Upstream error details", { status: 429 })
    }
    throw new Error(`Unexpected request to ${url}`)
  })

  doStream.mockResolvedValueOnce({
    stream: simulateReadableStream<LanguageModelV3StreamPart>({
      chunks: [
        {
          type: "tool-call",
          toolCallId: "unknown",
          toolName: "missingTool",
          input: "{}",
        },
        {
          type: "tool-call",
          toolCallId: "invalid",
          toolName: "webSearch",
          input: "{}",
        },
        {
          type: "tool-call",
          toolCallId: "failed",
          toolName: "webSearch",
          input: '{"query":"sample query"}',
        },
        { ...finish, finishReason: { unified: "tool-calls", raw: undefined } },
      ],
    }),
  })
  doStream.mockImplementation(async () => ({
    stream: simulateReadableStream({ chunks: [finish] }),
  }))

  const stream = await createChatTransport().sendMessages({
    chatId: "chat-1",
    trigger: "submit-message",
    messageId: undefined,
    abortSignal: undefined,
    messages: [
      {
        id: "user-message",
        role: "user",
        parts: [{ type: "text", text: "Search the web" }],
      },
    ],
    body: {
      chatId: "chat-1",
      model: modelId,
      enableSearch: true,
      enableImageGen: false,
    },
  })

  let assistantMessage: UIMessage | undefined
  for await (const message of readUIMessageStream({
    stream,
    terminateOnError: true,
  })) {
    assistantMessage = message
  }
  expect(messageRequests.mock.calls).toEqual([["GET"], ["POST"]])
  expect(assistantMessage?.metadata).toEqual({ model: modelId })

  const parts = assistantMessage?.parts ?? []
  expect(parts).toContainEqual(
    expect.objectContaining({
      toolCallId: "unknown",
      state: "output-error",
      errorText: "The model tried to call an unknown tool. Please try again.",
    })
  )

  render(<ToolInvocation toolInvocations={parts} />)
  fireEvent.click(screen.getByRole("button", { name: /tools executed/i }))
  for (const card of screen.getAllByRole("button", {
    name: /searching the web/i,
  })) {
    fireEvent.click(card)
  }
  expect(
    screen.getByText(
      "The model called a tool with invalid arguments. Please try again."
    )
  ).toBeTruthy()
  expect(
    screen.getByText("Too many requests right now. Please try again later.")
  ).toBeTruthy()
})

it("keeps unexpected errors out of chat responses", async () => {
  mockProjectChats()
  vi.mocked(consumeDailyUsage).mockRejectedValueOnce(
    new Error("Private diagnostic")
  )
  const response = await submitProjectChat("standalone-chat")
  expect(response.status).toBe(500)
  expect(await response.json()).toEqual({ error: "Internal server error" })
})

it("keeps provider details out of a standalone chat stream and logs", async () => {
  const { messageWrites } = mockProjectChats()
  doStream.mockRejectedValueOnce(
    new APICallError({
      message: "Private diagnostic",
      requestBodyValues: { input: "Private prompt" },
      url: "https://openrouter.test/api/v1/chat/completions",
      statusCode: 400,
    })
  )
  const response = await submitProjectChat("standalone-chat")
  const stream = await response.text()
  expect(stream).not.toContain("Private diagnostic")
  expect(stream).toMatch(/try again/i)
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(
    "Private"
  )
  expect(messageWrites).toEqual([])
})

it("leaves the saved exchange alone when regeneration stops mid-stream", async () => {
  vi.stubEnv("COMPOSIO_API_KEY", "")
  const writes: string[] = []
  mockSupabase({
    projectFetch: ({ pathname }, init) => {
      if (pathname !== "/rest/v1/messages" && pathname !== savePath) return
      if (init?.method === "GET") {
        return Response.json([
          { message_id: "first", role: "user", content: "First question" },
          { message_id: "answer", role: "assistant", content: "Old answer" },
        ])
      }
      writes.push(String(init?.method))
      return new Response(null, { status: 204 })
    },
  })
  doStream.mockResolvedValueOnce({
    stream: new ReadableStream<LanguageModelV3StreamPart>({
      start(controller) {
        controller.enqueue({ type: "text-start", id: "reply" })
        controller.enqueue({
          type: "text-delta",
          id: "reply",
          delta: "Partial answer ",
        })
      },
    }),
  })
  const request = new AbortController()
  const response = await POST(
    new Request("https://niro.test/api/chat", {
      method: "POST",
      signal: request.signal,
      body: JSON.stringify({
        chatId: "chat-1",
        model: modelId,
        trigger: "regenerate-message",
        messageId: "answer",
      }),
    })
  )
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader()
  if (!reader) throw new Error("Missing reply stream")
  let output = ""
  while (!output.includes("Partial")) {
    const chunk = await reader.read()
    if (chunk.done) throw new Error("No partial reply")
    output += chunk.value
  }

  request.abort()
  await reader.cancel()
  await new Promise((resolve) => setTimeout(resolve, 0))

  expect(writes).toEqual([])
  expect(after).not.toHaveBeenCalled()
  expect(doStream.mock.calls[0][0].abortSignal?.aborted).toBe(true)
})
