import "@/__tests__/ui-sdk-setup"
import { GeneratedImage } from "@/app/components/chat/generated-image"
import { MessageUser } from "@/app/components/chat/message-user"
import { useFileUpload } from "@/app/components/chat/use-file-upload"
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  within,
} from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

afterEach(() => vi.unstubAllGlobals())

const attachments = [
  {
    name: "notes.txt",
    contentType: "text/plain",
    url: "https://example.org/1.txt",
  },
  {
    name: "brief.pdf",
    contentType: "application/pdf",
    url: "https://example.org/2.pdf",
  },
]

it("displays original filenames for stored documents without opening them as images", () => {
  const files = [
    ...attachments,
    {
      name: "readme.md",
      contentType: "text/markdown",
      url: "https://example.org/3.md",
    },
    {
      name: "record.json",
      contentType: "application/json",
      url: "https://example.org/4.json",
    },
    {
      name: "budget.xlsx",
      contentType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      url: "https://example.org/5.xlsx",
    },
  ]
  render(
    <MessageUser
      id="test"
      copied={false}
      copyToClipboard={vi.fn()}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
      attachments={files}
    >
      Review these
    </MessageUser>
  )
  for (const file of files) expect(screen.getByText(file.name)).toBeTruthy()
  expect(screen.queryByRole("img")).toBeNull()
})

const storedFile = (path: string) =>
  `https://project.supabase.co/storage/v1/object/public/chat-attachments/${path}`

// Early uploads kept whatever followed the last dot of the original name, and some sit in a user folder.
it.each(["photo.png", "photo.jpg_large", "user-1/photo.jpg"])(
  "loads the stored photo %s through the owner-only route",
  (name) => {
    render(
      <MessageUser
        id="test"
        copied={false}
        copyToClipboard={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        attachments={[
          {
            name,
            contentType: "image/png",
            url: storedFile(`uploads/${name}`),
          },
        ]}
      >
        Look at this
      </MessageUser>
    )
    expect(screen.getByRole("img", { name }).getAttribute("src")).toBe(
      `/api/attachments/uploads/${name}`
    )
  }
)

it("opens a generated image through the owner-only route", async () => {
  render(
    <GeneratedImage
      url={storedFile("generated/new.webp")}
      prompt="A lighthouse"
    />
  )
  fireEvent.click(screen.getByRole("button"))
  const image = within(await screen.findByRole("dialog")).getByRole("img")
  expect(image.getAttribute("src")).toBe("/api/attachments/generated/new.webp")
})

it("reuses the completed upload when a later one fails", async () => {
  const files = attachments.map(
    ({ name, contentType }) => new File(["test"], name, { type: contentType })
  )
  const uploads: string[] = []
  vi.stubGlobal("fetch", async (_url: string, { body }: { body: FormData }) => {
    const file = body.get("file")
    if (!(file instanceof File)) throw new Error("Missing upload")
    uploads.push(file.name)
    if (uploads.length === 2)
      return Response.json({ error: "Try again" }, { status: 503 })
    return Response.json(attachments.find((entry) => entry.name === file.name))
  })
  const { result } = renderHook(useFileUpload)
  act(() => result.current.handleFileUpload(files))
  await act(async () => {
    await result.current.handleFileUploads("chat")
  })
  expect(result.current.files).toEqual(files)
  await act(async () => {
    expect(await result.current.handleFileUploads("chat")).toEqual(attachments)
  })
  expect(uploads).toEqual(["notes.txt", "brief.pdf", "brief.pdf"])
  expect(result.current.files).toEqual([])
})
