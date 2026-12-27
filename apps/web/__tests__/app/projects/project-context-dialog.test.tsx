import "@/__tests__/ui-sdk-setup"
import { ProjectContextDialog } from "@/app/(app)/p/[projectId]/project-context-dialog"
import { createClient } from "@/lib/supabase/client"
import { TanstackQueryProvider } from "@/lib/tanstack-query/tanstack-query-provider"
import type { Database, Tables } from "@niro/shared/database.types"
import { createClient as createSupabaseClient } from "@supabase/supabase-js"
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }))

afterEach(() => vi.unstubAllGlobals())

it("saves instructions and manages private files through the project context dialog", async () => {
  const project = {
    id: "123e4567-e89b-12d3-a456-426614174000",
    instructions: "Use bullet points.",
    name: "Research",
    user_id: "user-1",
    created_at: null,
  } satisfies Tables<"projects">
  const instructions = "Use plain language and cite the project files."
  const saveInstructions = vi.fn<typeof fetch>(async () =>
    Response.json({ instructions })
  )
  vi.mocked(createClient).mockReturnValue(
    createSupabaseClient<Database>(
      "https://project.supabase.test",
      "test-key",
      {
        accessToken: async () => "user-token",
        global: { fetch: saveInstructions },
      }
    )
  )
  const file = new File(["city\nMontréal\n"], "report.csv", {
    type: "text/csv",
  })
  const metadata = {
    id: "123e4567-e89b-12d3-a456-426614174001",
    name: file.name,
    media_type: file.type,
    size_bytes: file.size,
    created_at: "2026-11-18T12:00:00Z",
  }
  const fileListUrl = `/api/projects/${project.id}/files`
  const fileUrl = `${fileListUrl}/${metadata.id}`
  let isUploaded = false
  const requestFiles = vi.fn<typeof fetch>(async (url, init) => {
    if (url === fileListUrl && !init?.method)
      return Response.json(isUploaded ? [metadata] : [])
    if (url === fileListUrl && init?.method === "POST") {
      isUploaded = true
      return Response.json(metadata, { status: 201 })
    }
    if (url === fileUrl && init?.method === "DELETE") {
      isUploaded = false
      return new Response(null, { status: 204 })
    }
    throw new Error(`Unexpected file request ${url}`)
  })
  vi.stubGlobal("fetch", requestFiles)

  render(
    <TanstackQueryProvider>
      <ProjectContextDialog project={project} />
    </TanstackQueryProvider>
  )
  fireEvent.click(screen.getByRole("button", { name: "Project context" }))
  const dialog = await screen.findByRole("dialog", { name: "Project context" })
  const view = within(dialog)
  const editor = view.getByRole<HTMLTextAreaElement>("textbox", {
    name: "Instructions",
  })
  expect(editor.value).toBe(project.instructions)
  fireEvent.input(editor, { target: { value: instructions } })
  fireEvent.click(view.getByRole("button", { name: "Save instructions" }))
  expect(await view.findByText("Saved")).toBeTruthy()
  expect(saveInstructions).toHaveBeenCalledTimes(1)
  const [saveUrl, saveRequest] = saveInstructions.mock.calls[0]
  expect(new URL(String(saveUrl)).searchParams.get("id")).toBe(
    `eq.${project.id}`
  )
  expect(saveRequest).toMatchObject({
    method: "PATCH",
    body: JSON.stringify({ instructions }),
  })

  expect(await view.findByText("No files yet.")).toBeTruthy()
  fireEvent.click(view.getByRole("button", { name: "Add file" }))
  const picker = dialog.querySelector<HTMLInputElement>('input[type="file"]')
  if (!picker)
    throw new Error("The project dialog did not render a file picker")
  fireEvent.change(picker, {
    target: { files: [new File(["cells"], "budget.xlsx")] },
  })
  expect((await view.findByRole("alert")).textContent).toBe(
    "Excel files aren't supported. Save it as a CSV and try again."
  )
  fireEvent.change(picker, { target: { files: [file] } })
  const link = await view.findByRole("link", { name: file.name })
  expect(link.getAttribute("href")).toBe(fileUrl)
  const upload = requestFiles.mock.calls.find(
    ([, request]) => request?.method === "POST"
  )?.[1]
  expect(upload?.body).toBeInstanceOf(FormData)
  expect(upload?.body instanceof FormData && upload.body.get("file")).toBe(file)

  fireEvent.click(view.getByRole("button", { name: `Remove ${file.name}` }))
  const confirmation = await screen.findByRole("alertdialog", {
    name: "Remove file?",
  })
  expect(requestFiles).not.toHaveBeenCalledWith(fileUrl, { method: "DELETE" })
  fireEvent.click(
    within(confirmation).getByRole("button", { name: "Remove file" })
  )
  expect(await view.findByText("No files yet.")).toBeTruthy()
  expect(requestFiles).toHaveBeenCalledWith(fileUrl, { method: "DELETE" })
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
})
