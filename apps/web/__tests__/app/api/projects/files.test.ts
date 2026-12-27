// @vitest-environment node

import {
  DELETE as deleteFile,
  GET as downloadFile,
} from "@/app/api/projects/[projectId]/files/[fileId]/route"
import {
  GET as listFiles,
  POST as uploadFile,
} from "@/app/api/projects/[projectId]/files/route"
import { authenticateRequest } from "@/lib/auth/authenticate-request"
import type { Database } from "@niro/shared/database.types"
import { createClient } from "@supabase/supabase-js"
import { expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/auth/authenticate-request", () => ({
  authenticateRequest: vi.fn(),
}))

const projectId = "123e4567-e89b-12d3-a456-426614174000"
const otherProjectId = "123e4567-e89b-12d3-a456-426614174001"
const fileId = "123e4567-e89b-12d3-a456-426614174002"
const endpoint = `https://niro.test/api/projects/${projectId}/files`
const context = { params: Promise.resolve({ projectId }) }
const itemContext = { params: Promise.resolve({ projectId, fileId }) }

type FileRow = Database["public"]["Tables"]["project_files"]["Row"]
type FileInsert = Database["public"]["Tables"]["project_files"]["Insert"]

function authenticateWithProject(files: FileRow[] = []) {
  const supabase = createClient<Database>(
    "https://project.supabase.test",
    "test-key",
    {
      accessToken: async () => "user-token",
      global: {
        fetch: async (input, init) => {
          const { pathname, searchParams } = new URL(String(input))
          if (pathname === "/rest/v1/projects") {
            const isOwned =
              searchParams.get("id") === `eq.${projectId}` &&
              searchParams.get("user_id") === "eq.user-1"
            return Response.json(isOwned ? [{ id: projectId }] : [])
          }
          if (pathname !== "/rest/v1/project_files") {
            throw new Error(`Unexpected request to ${pathname}`)
          }

          const selectedColumns = searchParams.get("select")?.split(",")
          const projectRows = files.filter(
            (file) =>
              searchParams.get("project_id") === `eq.${file.project_id}` &&
              (!searchParams.has("id") ||
                searchParams.get("id") === `eq.${file.id}`)
          )
          const projectFields = (file: FileRow) =>
            Object.fromEntries(
              Object.entries(file).filter(
                ([key]) => selectedColumns?.includes(key) ?? true
              )
            )

          if (init?.method === "POST" && typeof init.body === "string") {
            const insert: FileInsert = JSON.parse(init.body)
            const inserted: FileRow = {
              ...insert,
              id: fileId,
              created_at: "2026-11-18T12:00:00Z",
              size_bytes: Buffer.from(insert.content.slice(2), "hex").length,
            }
            files.push(inserted)
            return Response.json(projectFields(inserted), { status: 201 })
          }
          if (init?.method === "DELETE") {
            for (const file of projectRows) files.splice(files.indexOf(file), 1)
          }
          return Response.json(projectRows.map(projectFields))
        },
      },
    }
  )
  vi.mocked(authenticateRequest).mockResolvedValue({
    userId: "user-1",
    supabase,
  })
}

function multipartRequest(file: File, url = endpoint) {
  const body = new FormData()
  body.append("file", file)
  return new Request(url, { method: "POST", body })
}

it("uploads a private project file, lists metadata, downloads the original bytes, and deletes it", async () => {
  authenticateWithProject()
  const content = "city,population\r\nMontréal,1762949\r\n"
  const file = new File([content], "relevé.csv", {
    type: "application/vnd.ms-excel",
  })
  const metadata = {
    id: fileId,
    name: file.name,
    media_type: "text/csv",
    size_bytes: file.size,
    created_at: "2026-11-18T12:00:00Z",
  }

  const upload = await uploadFile(multipartRequest(file), context)
  expect(upload.status).toBe(201)
  expect(await upload.json()).toEqual(metadata)
  const list = await listFiles(new Request(endpoint), context)
  expect(list.status).toBe(200)
  expect(await list.json()).toEqual([metadata])

  const itemUrl = `${endpoint}/${fileId}`
  const download = await downloadFile(new Request(itemUrl), itemContext)
  expect(download.status).toBe(200)
  expect(download.headers.get("content-type")).toBe("text/csv")
  expect(download.headers.get("cache-control")).toContain("no-store")
  expect(download.headers.get("content-disposition")).toMatch(/^attachment;/)
  expect(new Uint8Array(await download.arrayBuffer())).toEqual(
    new TextEncoder().encode(content)
  )

  const mismatchedContext = {
    params: Promise.resolve({ projectId: otherProjectId, fileId }),
  }
  const mismatchedUrl = itemUrl.replace(projectId, otherProjectId)
  expect(
    (await downloadFile(new Request(mismatchedUrl), mismatchedContext)).status
  ).toBe(404)
  expect(
    (
      await deleteFile(
        new Request(mismatchedUrl, { method: "DELETE" }),
        mismatchedContext
      )
    ).status
  ).toBe(404)
  expect(
    (await deleteFile(new Request(itemUrl, { method: "DELETE" }), itemContext))
      .status
  ).toBe(204)
  expect(
    await (await listFiles(new Request(endpoint), context)).json()
  ).toEqual([])
})

it("prevents listing or uploading files for an unowned project", async () => {
  authenticateWithProject()
  const otherContext = {
    params: Promise.resolve({ projectId: otherProjectId }),
  }
  const otherEndpoint = endpoint.replace(projectId, otherProjectId)
  const file = new File(["Private notes"], "notes.txt", { type: "text/plain" })

  expect(
    (await listFiles(new Request(otherEndpoint), otherContext)).status
  ).toBe(404)
  expect(
    (await uploadFile(multipartRequest(file, otherEndpoint), otherContext))
      .status
  ).toBe(404)
  expect(
    await (await listFiles(new Request(endpoint), context)).json()
  ).toEqual([])
})

it("requires authentication to download a project file", async () => {
  vi.mocked(authenticateRequest).mockResolvedValue({
    userId: null,
    supabase: null,
  })

  const response = await downloadFile(
    new Request(`${endpoint}/${fileId}`),
    itemContext
  )

  expect(response.status).toBe(401)
})

it("rejects a sixth file without replacing an existing project file", async () => {
  authenticateWithProject(
    Array.from({ length: 5 }, (_, index) => ({
      id: `${fileId.slice(0, -1)}${index}`,
      project_id: projectId,
      slot: index + 1,
      name: `notes-${index + 1}.txt`,
      media_type: "text/plain",
      content: "\\x41",
      size_bytes: 1,
      created_at: "2026-11-18T12:00:00Z",
    }))
  )
  const file = new File(["One more file"], "extra.txt", { type: "text/plain" })
  const before = await (await listFiles(new Request(endpoint), context)).json()

  const response = await uploadFile(multipartRequest(file), context)

  expect(response.status).toBe(409)
  expect(
    await (await listFiles(new Request(endpoint), context)).json()
  ).toEqual(before)
})

it.each(["budget.xls", "Budget.XLSX"])(
  "asks for a CSV instead of %s",
  async (name) => {
    authenticateWithProject()
    const upload = await uploadFile(
      multipartRequest(new File(["cells"], name)),
      context
    )

    expect(upload.status).toBe(400)
    expect(await upload.json()).toEqual({
      error: "Excel files aren't supported. Save it as a CSV and try again.",
    })
    expect(
      await (await listFiles(new Request(endpoint), context)).json()
    ).toEqual([])
  }
)

it("uploads a PDF", async () => {
  authenticateWithProject()
  const upload = await uploadFile(
    multipartRequest(new File(["%PDF-1.7\n"], "brief.pdf")),
    context
  )

  expect(upload.status).toBe(201)
  expect(await upload.json()).toMatchObject({ media_type: "application/pdf" })
})

const oversizedPdf = new Uint8Array(2 * 1024 * 1024 + 1)
oversizedPdf.set(new TextEncoder().encode("%PDF-1.7\n"))

it.each([
  { name: "page.html", type: "text/html", content: "<h1>Example</h1>" },
  {
    name: "invalid.txt",
    type: "text/plain",
    content: Uint8Array.of(0xc3, 0x28),
  },
  {
    name: "oversized.txt",
    type: "text/plain",
    content: "x".repeat(64 * 1024 + 1),
  },
  { name: "oversized.pdf", type: "application/pdf", content: oversizedPdf },
])(
  "rejects $name and leaves the project files empty",
  async ({ name, type, content }) => {
    authenticateWithProject()
    const upload = await uploadFile(
      multipartRequest(new File([content], name, { type })),
      context
    )
    expect(upload.status).toBe(400)
    expect(
      await (await listFiles(new Request(endpoint), context)).json()
    ).toEqual([])
  }
)
