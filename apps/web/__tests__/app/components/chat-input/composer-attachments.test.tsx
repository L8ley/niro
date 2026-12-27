import { allFeatures } from "@/__tests__/features"
import "@/__tests__/ui-sdk-setup"
import { fireEvent, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { messageBox, renderComposer } from "./render-composer"

vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ features: allFeatures }),
}))
vi.mock("@/lib/model-store/provider", () => ({
  useModelCatalog: () => ({
    models: [
      { id: "vision-model", tools: false, vision: true },
      { id: "text-model", tools: false, vision: false },
    ],
    catalogStatus: "ready",
    refreshAll: vi.fn(),
  }),
}))
vi.mock("@/app/components/model-selector/base", () => ({
  ModelSelector: () => null,
}))

const selectedModel = "vision-model"
const previewUrls = new Map<string, Blob>()

beforeEach(() => {
  previewUrls.clear()
  let created = 0
  Object.assign(URL, {
    createObjectURL: (file: Blob) => {
      const url = `blob:http://localhost/${++created}`
      previewUrls.set(url, file)
      return url
    },
    revokeObjectURL: (url: string) => previewUrls.delete(url),
  })
})
afterEach(() => {
  Reflect.deleteProperty(URL, "createObjectURL")
  Reflect.deleteProperty(URL, "revokeObjectURL")
})

const imageFile = () => new File(["pixels"], "image.png", { type: "image/png" })

function paste(...items: Array<{ type: string; file?: File }>) {
  return fireEvent.paste(messageBox(), {
    clipboardData: {
      items: items.map(({ type, file }) => ({
        kind: file ? "file" : "string",
        type,
        getAsFile: () => file ?? null,
      })),
    },
  })
}

it("previews an image, names each file and removes only the chosen one", async () => {
  const photo = imageFile()
  const notes = new File(["x".repeat(1536)], "notes.txt", {
    type: "text/plain",
  })
  const { onFileRemove, unmount } = renderComposer({
    selectedModel,
    files: [notes, photo],
  })

  expect(screen.getByText("notes.txt")).toBeTruthy()
  expect(screen.getByText(/^1\.50?\s?kB$/i)).toBeTruthy()
  const preview = screen.getByRole("img", { name: "image.png" })
  expect(previewUrls.get(preview.getAttribute("src") ?? "")).toBe(photo)

  fireEvent.click(screen.getByRole("button", { name: "Remove notes.txt" }))
  expect(onFileRemove).toHaveBeenCalledExactlyOnceWith(notes)
  await waitFor(() => expect(screen.queryByText("notes.txt")).toBeNull())
  expect(screen.getByRole("button", { name: "Remove image.png" })).toBeTruthy()

  unmount()
  expect(previewUrls.size).toBe(0)
})

it("keeps the second copy removable after the first copy of a file is removed", async () => {
  const [first, second] = [imageFile(), imageFile()]
  const { onFileRemove } = renderComposer({
    selectedModel,
    files: [first, second],
  })
  const removeButtons = () =>
    screen.getAllByRole("button", { name: "Remove image.png" })

  const [removeFirst, removeSecond] = removeButtons()
  fireEvent.click(removeFirst)
  await waitFor(() => expect(removeButtons()).toHaveLength(1))
  expect(removeButtons()[0]).toBe(removeSecond)
  fireEvent.click(removeSecond)

  expect(onFileRemove.mock.calls).toEqual([[first], [second]])
  expect(onFileRemove.mock.calls[1][0]).toBe(second)
  await waitFor(() => expect(screen.queryByText("image.png")).toBeNull())
})

it("gives each pasted image its own name", () => {
  const { onFileUpload } = renderComposer({ selectedModel })
  const photo = new File(["pixels"], "image.png", { type: "image/jpeg" })

  paste({ type: "image/png", file: imageFile() })
  paste({ type: "image/jpeg", file: photo })

  expect(onFileUpload.mock.calls.flat(2).map(({ name }) => name)).toEqual([
    "Pasted 1.png",
    "Pasted 2.jpeg",
  ])
})

it("locks the draft and attachments while files upload, until the reply starts", () => {
  const { onSend, onFileRemove, update } = renderComposer({
    selectedModel,
    value: "Read this",
    files: [new File(["notes"], "notes.txt", { type: "text/plain" })],
    isSubmitting: true,
  })
  const removeFile = () =>
    fireEvent.click(screen.getByRole("button", { name: "Remove notes.txt" }))

  expect(messageBox().readOnly).toBe(true)
  expect(screen.getByText("Uploading files…").getAttribute("role")).toBe(
    "status"
  )
  screen.getByRole("button", { name: "Remove notes.txt" }).focus()
  expect(document.activeElement?.getAttribute("aria-label")).toBe(
    "Remove notes.txt"
  )
  removeFile()
  expect(onFileRemove).not.toHaveBeenCalled()
  fireEvent.keyDown(messageBox(), { key: "Enter" })
  expect(onSend).not.toHaveBeenCalled()

  update({ status: "streaming" })
  expect(messageBox().readOnly).toBe(false)
  expect(screen.queryByText("Uploading files…")).toBeNull()
  removeFile()
  expect(onFileRemove).toHaveBeenCalledOnce()
})

it("explains a failed upload and offers to retry or remove the file", () => {
  const file = new File(["%PDF"], "brief.pdf", { type: "application/pdf" })
  const { onSend, onFileRemove } = renderComposer({
    selectedModel,
    value: "Read this",
    files: [file],
    uploadFailure: { file, message: "Storage is unavailable" },
  })

  const alert = screen.getByRole("alert")
  expect(alert.textContent).toContain("brief.pdf")
  expect(alert.textContent).toContain("Storage is unavailable")
  fireEvent.click(screen.getByRole("button", { name: "Retry" }))
  expect(onSend).toHaveBeenCalledExactlyOnceWith("Read this")
  fireEvent.click(screen.getByRole("button", { name: "Remove" }))
  expect(onFileRemove).toHaveBeenCalledExactlyOnceWith(file)
})

it("attaches a pasted image without blocking text pasted with it", async () => {
  const { onFileUpload } = renderComposer({ selectedModel })

  expect(paste({ type: "text/plain" })).toBe(true)
  expect(onFileUpload).not.toHaveBeenCalled()

  expect(
    paste({ type: "text/plain" }, { type: "image/png", file: imageFile() })
  ).toBe(true)
  expect(
    await screen.findByRole("button", {
      name: /^Remove .+\.png$/,
    })
  ).toBeTruthy()
  expect(onFileUpload.mock.calls[0][0].map(({ type }) => type)).toEqual([
    "image/png",
  ])
})

it("ignores images pasted by a guest but not text", () => {
  const { onFileUpload } = renderComposer({
    selectedModel,
    isUserAuthenticated: false,
  })

  expect(paste({ type: "image/png", file: imageFile() })).toBe(false)
  expect(onFileUpload).not.toHaveBeenCalled()
  expect(paste({ type: "text/plain" })).toBe(true)
})

it("hides suggestions when they are off or a file is attached", () => {
  const { update } = renderComposer({ selectedModel, hasSuggestions: false })
  expect(screen.queryByRole("button", { name: "Code" })).toBeNull()

  update({ hasSuggestions: true })
  expect(screen.getByRole("button", { name: "Code" })).toBeTruthy()

  paste({ type: "image/png", file: imageFile() })
  expect(screen.queryByRole("button", { name: "Code" })).toBeNull()
})

it("keeps pasted pictures out of a text-only chat", () => {
  const { onFileUpload } = renderComposer({ selectedModel: "text-model" })
  paste({ type: "image/png", file: imageFile() })
  expect(onFileUpload).not.toHaveBeenCalled()
})

it("keeps only supported images from a mixed paste", () => {
  const { onFileUpload } = renderComposer({ selectedModel })
  const unsupported = new File(["file"], "image.bmp", { type: "image/bmp" })
  paste(
    { type: unsupported.type, file: unsupported },
    { type: "image/png", file: imageFile() }
  )
  expect(
    onFileUpload.mock.calls.flatMap(([files]) => files.map((file) => file.type))
  ).toEqual(["image/png"])
})
