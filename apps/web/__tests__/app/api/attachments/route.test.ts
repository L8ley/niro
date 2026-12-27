// @vitest-environment node

import { POST } from "@/app/api/attachments/route"
import { UsageLimitError } from "@/lib/api"
import { authenticateRequest } from "@/lib/auth/authenticate-request"
import { createSupabaseAdmin } from "@/lib/supabase/admin"
import { consumeDailyUsage, releaseDailyUsage } from "@/lib/usage"
import { fileTypeFromBuffer } from "file-type"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/auth/authenticate-request", () => ({
  authenticateRequest: vi.fn(),
}))

vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdmin: vi.fn() }))
vi.mock("@/lib/usage", () => ({
  consumeDailyUsage: vi.fn(),
  releaseDailyUsage: vi.fn(),
}))
vi.mock("file-type", { spy: true })

const claimedAt = "2026-11-18T23:59:00.000Z"

type MockSupabaseOptions = {
  chat?: { id: string } | null
  uploadError?: { message: string } | null
  insertError?: { message: string } | null
  closeError?: { message: string } | null
  publicUrl?: string
}

function createMockSupabase({
  chat = { id: "chat-1" },
  uploadError = null,
  insertError = null,
  closeError = null,
  publicUrl = "https://example.test/uploads/file.png",
}: MockSupabaseOptions = {}) {
  const insert = vi.fn().mockResolvedValue({ error: insertError })
  const closeRecord = vi.fn().mockResolvedValue({ error: closeError })
  const update = vi.fn(() => ({ eq: closeRecord }))
  const deleteRecord = vi.fn().mockResolvedValue({ error: null })
  const remove = vi.fn().mockResolvedValue({ error: null })
  const upload = vi.fn().mockResolvedValue({ error: uploadError })
  const getPublicUrl = vi.fn().mockReturnValue({ data: { publicUrl } })

  const chatQuery = {
    select: vi.fn(() => chatQuery),
    eq: vi.fn(() => chatQuery),
    maybeSingle: vi.fn().mockResolvedValue({ data: chat, error: null }),
  }
  const supabase = {
    from: vi.fn((table: string) => {
      if (table !== "chats") throw new Error(`Unexpected table: ${table}`)
      return chatQuery
    }),
    storage: { from: vi.fn(() => ({ upload, remove, getPublicUrl })) },
  }
  vi.mocked(createSupabaseAdmin).mockReturnValue({
    from: (table: string) => {
      if (table !== "chat_attachments") {
        throw new Error(`Unexpected table: ${table}`)
      }
      return { insert, update, delete: () => ({ eq: deleteRecord }) }
    },
  } as never)

  return {
    supabase,
    insert,
    update,
    closeRecord,
    deleteRecord,
    upload,
    remove,
    getPublicUrl,
  }
}

function mockAuthedUser(
  supabase: ReturnType<typeof createMockSupabase>["supabase"],
  userId = "user-123"
) {
  vi.mocked(authenticateRequest).mockResolvedValue({
    userId,
    supabase: supabase as never,
  })
}

function mockUnauthed() {
  vi.mocked(authenticateRequest).mockResolvedValue({
    userId: null,
    supabase: null,
  })
}

function makeRequest(form: FormData): Request {
  return { formData: async () => form } as unknown as Request
}

function multipartRequest(file: File): Request {
  const form = new FormData()
  form.append("file", file)
  form.append("chatId", "chat-1")
  return new Request("https://niro.test/api/attachments", {
    method: "POST",
    body: form,
  })
}

function makeFile(name: string, type: string, size?: number): File {
  const bytes = new Uint8Array([1, 2, 3, 4])
  const file = new File(["test-content"], name, { type })
  Object.defineProperty(file, "arrayBuffer", {
    value: () => Promise.resolve(bytes.buffer),
  })
  if (size !== undefined) {
    Object.defineProperty(file, "size", { value: size })
  }
  return file
}

function mockMime(mime: string, ext: string) {
  vi.mocked(fileTypeFromBuffer).mockResolvedValue({
    mime,
    ext,
  } as Awaited<ReturnType<typeof fileTypeFromBuffer>>)
}

describe("POST /api/attachments", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.spyOn(console, "error").mockImplementation(() => {})
    vi.mocked(consumeDailyUsage).mockResolvedValue(claimedAt)
  })

  it("returns 401 when unauthenticated", async () => {
    mockUnauthed()
    const form = new FormData()
    form.append("file", makeFile("a.png", "image/png"))
    form.append("chatId", "chat-1")

    const res = await POST(makeRequest(form))

    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: "Unauthorized" })
  })

  it("returns 400 when file is missing", async () => {
    const { supabase } = createMockSupabase()
    mockAuthedUser(supabase)
    const form = new FormData()
    form.append("chatId", "chat-1")

    const res = await POST(makeRequest(form))

    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/missing/i)
  })

  it("returns 400 when chatId is missing", async () => {
    const { supabase } = createMockSupabase()
    mockAuthedUser(supabase)
    const form = new FormData()
    form.append("file", makeFile("a.png", "image/png"))

    const res = await POST(makeRequest(form))

    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/missing/i)
  })

  it("returns 400 when file exceeds size limit", async () => {
    const { supabase } = createMockSupabase()
    mockAuthedUser(supabase)
    const form = new FormData()
    form.append("file", makeFile("big.png", "image/png", 11 * 1024 * 1024))
    form.append("chatId", "chat-1")

    const res = await POST(makeRequest(form))

    expect(res.status).toBe(400)
    expect((await res.json()).error).toContain("10MB")
  })

  it("returns 429 without storing the file once the daily limit is reached", async () => {
    vi.mocked(consumeDailyUsage).mockRejectedValueOnce(
      new UsageLimitError(
        "Daily file upload limit reached",
        new Date("2026-11-18T23:59:00.000Z")
      )
    )
    const { supabase, upload, insert } = createMockSupabase()
    mockAuthedUser(supabase)

    const res = await POST(multipartRequest(new File(["notes"], "notes.txt")))

    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({
      error: "Daily file upload limit reached",
      code: "DAILY_FILE_LIMIT_REACHED",
      resetAt: "2026-11-19T00:00:00.000Z",
    })
    expect(insert).not.toHaveBeenCalled()
    expect(upload).not.toHaveBeenCalled()
    expect(releaseDailyUsage).not.toHaveBeenCalled()
  })

  it("won't add a file to a chat the user doesn't own", async () => {
    const { supabase, upload, insert } = createMockSupabase({ chat: null })
    mockAuthedUser(supabase)

    const res = await POST(multipartRequest(new File(["notes"], "notes.txt")))

    expect(res.status).toBe(404)
    expect(consumeDailyUsage).not.toHaveBeenCalled()
    expect(insert).not.toHaveBeenCalled()
    expect(upload).not.toHaveBeenCalled()
  })

  it("returns 400 when magic-byte detection fails", async () => {
    const { supabase } = createMockSupabase()
    mockAuthedUser(supabase)
    vi.mocked(fileTypeFromBuffer).mockResolvedValue(undefined)
    const form = new FormData()
    form.append("file", makeFile("mystery.bin", "application/octet-stream"))
    form.append("chatId", "chat-1")

    const res = await POST(makeRequest(form))

    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/not supported/i)
  })

  it("returns 400 when detected MIME is not in allow-list", async () => {
    const { supabase } = createMockSupabase()
    mockAuthedUser(supabase)
    mockMime("application/x-executable", "exe")
    const form = new FormData()
    form.append("file", makeFile("safe.png", "image/png"))
    form.append("chatId", "chat-1")

    const res = await POST(makeRequest(form))

    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/not supported/i)
  })

  it.each([
    { name: "budget.xls", mime: "application/x-cfb", ext: "cfb" },
    {
      name: "Budget.XLSX",
      mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ext: "xlsx",
    },
  ])("asks for a CSV instead of $name", async ({ name, mime, ext }) => {
    const { supabase, upload } = createMockSupabase()
    mockAuthedUser(supabase)
    mockMime(mime, ext)

    const res = await POST(multipartRequest(new File(["cells"], name)))

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({
      error: "Excel files aren't supported. Save it as a CSV and try again.",
    })
    expect(upload).not.toHaveBeenCalled()
  })

  it.each([
    {
      name: "notes.txt",
      ext: "txt",
      type: "text/plain",
      content: "Café\n résumé\n",
    },
    {
      name: "report.csv",
      ext: "csv",
      type: "text/csv",
      content: 'name,city\n"Sam, Jr.",Montréal\n',
    },
    {
      name: "materials.csv",
      ext: "csv",
      type: "text/csv",
      content: "BM,price\nsteel,12\n",
    },
    {
      name: "readme.md",
      ext: "md",
      type: "text/markdown",
      content: "# Café\n\n**Résumé**\n",
    },
    {
      name: "settings.json",
      ext: "json",
      type: "application/json",
      content: '{"city":"Montréal"}\n',
    },
    {
      name: "excel.csv",
      ext: "csv",
      type: "text/csv",
      content: "city\nMontréal\n",
      declaredType: "application/vnd.ms-excel",
    },
    {
      name: "missing-type.CSV",
      ext: "csv",
      type: "text/csv",
      content: "city\nMontréal\n",
      declaredType: "",
    },
    {
      name: "brief.pdf",
      ext: "pdf",
      type: "application/pdf",
      content: "%PDF-1.7\n",
    },
    { name: "pixel.gif", ext: "gif", type: "image/gif", content: "GIF89a" },
    {
      name: "generic-type.csv",
      ext: "csv",
      type: "text/csv",
      content: "city\nMontréal\n",
      declaredType: "application/octet-stream",
    },
  ])(
    "uploads $name as $type with its original bytes",
    async ({ name, ext, type, content, declaredType }) => {
      const { supabase, upload, insert } = createMockSupabase()
      mockAuthedUser(supabase)
      const file = new File([content], name, { type: declaredType ?? type })

      const res = await POST(multipartRequest(file))

      expect(res.status).toBe(200)
      expect(await res.json()).toMatchObject({ name, contentType: type })
      expect(upload).toHaveBeenCalledOnce()
      const [path, blob, options] = upload.mock.calls[0]
      expect(path).toMatch(new RegExp(`^uploads/.+\\.${ext}$`))
      expect(blob.type).toBe(type)
      expect(options).toEqual({ contentType: type })
      expect(new Uint8Array(await blob.arrayBuffer())).toEqual(
        new TextEncoder().encode(content)
      )
      expect(insert).toHaveBeenCalledWith(
        expect.objectContaining({
          file_name: name,
          file_type: type,
          file_size: file.size,
        })
      )
    }
  )

  it.each([
    {
      name: "renamed.txt",
      type: "text/plain",
      content: Uint8Array.from(
        Buffer.from(
          "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
          "base64"
        )
      ),
    },
    {
      name: "invalid-utf8.txt",
      type: "text/plain",
      content: Uint8Array.of(0x48, 0x65, 0x6c, 0x6c, 0x6f, 0xc3, 0x28),
    },
    {
      name: "unsupported.log",
      type: "text/plain",
      content: "Application started\n",
    },
    { name: "malformed.json", type: "application/json", content: '{"city":}' },
  ])("rejects $name without storing it", async ({ name, type, content }) => {
    const { supabase, upload, insert } = createMockSupabase()
    mockAuthedUser(supabase)

    const res = await POST(
      multipartRequest(new File([content], name, { type }))
    )

    expect(res.status).toBe(400)
    expect(consumeDailyUsage).not.toHaveBeenCalled()
    expect(upload).not.toHaveBeenCalled()
    expect(insert).not.toHaveBeenCalled()
  })

  it("approves the file only while storing it, and returns the attachment", async () => {
    const { supabase, upload, insert, update, closeRecord, getPublicUrl } =
      createMockSupabase({ publicUrl: "https://cdn.test/uploads/abc.png" })
    mockAuthedUser(supabase, "user-xyz")
    mockMime("image/png", "png")
    const form = new FormData()
    form.append("file", makeFile("photo.png", "image/png"))
    form.append("chatId", "chat-42")

    const res = await POST(makeRequest(form))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toEqual({
      name: "photo.png",
      contentType: "image/png",
      url: "https://cdn.test/uploads/abc.png",
    })

    expect(supabase.storage.from).toHaveBeenCalledWith("chat-attachments")
    expect(upload).toHaveBeenCalledTimes(1)
    const [path, blob, opts] = upload.mock.calls[0]
    expect(path).toMatch(/^uploads\/.+\.png$/)
    expect(blob).toBeInstanceOf(Blob)
    expect(opts).toEqual({ contentType: "image/png" })

    expect(getPublicUrl).toHaveBeenCalledWith(path)
    expect(insert.mock.invocationCallOrder[0]).toBeLessThan(
      upload.mock.invocationCallOrder[0]
    )
    expect(consumeDailyUsage).toHaveBeenCalledExactlyOnceWith(
      "user-xyz",
      "upload"
    )
    expect(releaseDailyUsage).not.toHaveBeenCalled()

    expect(insert).toHaveBeenCalledWith({
      chat_id: "chat-42",
      user_id: "user-xyz",
      file_url: "https://cdn.test/uploads/abc.png",
      file_name: "photo.png",
      file_type: "image/png",
      file_size: expect.any(Number),
      accepts_file: true,
    })
    expect(update).toHaveBeenCalledExactlyOnceWith({ accepts_file: false })
    expect(closeRecord).toHaveBeenCalledExactlyOnceWith(
      "file_url",
      "https://cdn.test/uploads/abc.png"
    )
    expect(upload.mock.invocationCallOrder[0]).toBeLessThan(
      closeRecord.mock.invocationCallOrder[0]
    )
  })

  it("returns 400 when the body isn't a form", async () => {
    mockAuthedUser(createMockSupabase().supabase)

    const res = await POST(
      new Request("https://niro.test/api/attachments", {
        method: "POST",
        body: "{}",
        headers: { "Content-Type": "application/json" },
      })
    )

    expect(res.status).toBe(400)
  })

  it("hides database details when usage can't be recorded", async () => {
    vi.mocked(consumeDailyUsage).mockRejectedValueOnce(new Error("relation x"))
    const { supabase, upload } = createMockSupabase()
    mockAuthedUser(supabase)

    const res = await POST(multipartRequest(new File(["notes"], "notes.txt")))

    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: "Failed to upload file" })
    expect(upload).not.toHaveBeenCalled()
    expect(releaseDailyUsage).not.toHaveBeenCalled()
  })

  it.each([
    ["storing the file", { uploadError: { message: "storage down" } }],
    ["closing its record", { closeError: { message: "database down" } }],
  ])("leaves nothing behind when %s fails", async (_step, failure) => {
    const { supabase, upload, remove, deleteRecord } =
      createMockSupabase(failure)
    mockAuthedUser(supabase)

    const res = await POST(multipartRequest(new File(["notes"], "notes.txt")))

    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: "Failed to upload file" })
    expect(deleteRecord).toHaveBeenCalledExactlyOnceWith(
      "file_url",
      "https://example.test/uploads/file.png"
    )
    expect(remove).toHaveBeenCalledExactlyOnceWith([upload.mock.calls[0][0]])
    expect(deleteRecord.mock.invocationCallOrder[0]).toBeLessThan(
      remove.mock.invocationCallOrder[0]
    )
    expect(releaseDailyUsage).toHaveBeenCalledExactlyOnceWith(
      "user-123",
      "upload",
      claimedAt
    )
  })

  it("returns the upload without storing the file when recording it fails", async () => {
    const { supabase, upload } = createMockSupabase({
      insertError: { message: "insert blew up" },
    })
    mockAuthedUser(supabase)

    const res = await POST(multipartRequest(new File(["notes"], "notes.txt")))

    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: "Failed to upload file" })
    expect(upload).not.toHaveBeenCalled()
    expect(releaseDailyUsage).toHaveBeenCalledExactlyOnceWith(
      "user-123",
      "upload",
      claimedAt
    )
  })
})
