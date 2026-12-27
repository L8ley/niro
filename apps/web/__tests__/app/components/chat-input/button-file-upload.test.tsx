import "@/__tests__/ui-sdk-setup"
import { ButtonFileUpload } from "@/app/components/chat-input/button-file-upload"
import { Button } from "@/components/ui/button"
import { Toaster } from "@/components/ui/toast"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { toast } from "@ui-sdk/react/toast"
import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/model-store/provider", () => ({
  useModelCatalog: () => ({
    models: [
      { id: "vision-model", vision: true },
      { id: "text-model", vision: false },
    ],
  }),
}))

afterEach(() => toast.dismiss())

function Attachments({
  initialFiles = [],
  onFilesAdded,
}: {
  initialFiles?: File[]
  onFilesAdded: (files: File[]) => void
}) {
  const [files, setFiles] = useState(initialFiles)

  return (
    <>
      <ButtonFileUpload
        files={files}
        onFileUpload={(added) => {
          onFilesAdded(added)
          setFiles((current) => [...current, ...added])
        }}
        isUserAuthenticated
        model="vision-model"
      />
      <Button onClick={() => setFiles([])}>Clear attachments</Button>
      <output aria-label="Selected files">
        {files.map((file) => file.name).join(", ")}
      </output>
      <Toaster />
    </>
  )
}

function filePicker(container: HTMLElement) {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')
  if (!input)
    throw new Error("The attachment control did not render a file picker")
  return input
}

describe("ButtonFileUpload", () => {
  it("adds only new files when a selection already exists", async () => {
    const existing = new File(["existing"], "existing.txt", {
      type: "text/plain",
    })
    const first = new File(["first"], "first.png", { type: "image/png" })
    const second = new File(["second"], "second.md", { type: "text/markdown" })
    const onFilesAdded = vi.fn()
    const { container } = render(
      <Attachments initialFiles={[existing]} onFilesAdded={onFilesAdded} />
    )

    fireEvent.change(filePicker(container), { target: { files: [first] } })
    await waitFor(() =>
      expect(screen.getByLabelText("Selected files").textContent).toBe(
        "existing.txt, first.png"
      )
    )
    fireEvent.change(filePicker(container), { target: { files: [second] } })
    await waitFor(() =>
      expect(screen.getByLabelText("Selected files").textContent).toBe(
        "existing.txt, first.png, second.md"
      )
    )

    expect(onFilesAdded).toHaveBeenNthCalledWith(1, [first])
    expect(onFilesAdded).toHaveBeenNthCalledWith(2, [second])
    expect(onFilesAdded).toHaveBeenCalledTimes(2)
  })

  it("can select a file again after its parent clears the attachments", async () => {
    const file = new File(["notes"], "notes.txt", { type: "text/plain" })
    const onFilesAdded = vi.fn()
    const { container } = render(<Attachments onFilesAdded={onFilesAdded} />)

    fireEvent.change(filePicker(container), { target: { files: [file] } })
    await waitFor(() =>
      expect(screen.getByLabelText("Selected files").textContent).toBe(
        "notes.txt"
      )
    )
    fireEvent.click(screen.getByRole("button", { name: "Clear attachments" }))
    expect(screen.getByLabelText("Selected files").textContent).toBe("")
    fireEvent.change(filePicker(container), { target: { files: [file] } })
    await waitFor(() =>
      expect(screen.getByLabelText("Selected files").textContent).toBe(
        "notes.txt"
      )
    )
    expect(onFilesAdded).toHaveBeenCalledTimes(2)
  })

  it("accepts PDF attachments supported by the upload API", async () => {
    const file = new File(["%PDF-1.7"], "notes.pdf", {
      type: "application/pdf",
    })
    const onFilesAdded = vi.fn()
    const { container } = render(<Attachments onFilesAdded={onFilesAdded} />)

    fireEvent.change(filePicker(container), { target: { files: [file] } })

    await waitFor(() =>
      expect(screen.getByLabelText("Selected files").textContent).toBe(
        "notes.pdf"
      )
    )
    expect(onFilesAdded).toHaveBeenCalledExactlyOnceWith([file])
  })

  it("accepts CSV files with missing, generic or Excel MIME types", async () => {
    const files = [
      new File(["city\nMontréal\n"], "report.CSV"),
      new File(["city\nQuébec\n"], "other.CSV", {
        type: "application/octet-stream",
      }),
      new File(["city\nLaval\n"], "windows.csv", {
        type: "application/vnd.ms-excel",
      }),
    ]
    const onFilesAdded = vi.fn()
    const { container } = render(<Attachments onFilesAdded={onFilesAdded} />)

    const input = filePicker(container)
    expect(input.accept.split(",")).toContain(".csv")
    fireEvent.change(input, { target: { files } })

    await waitFor(() =>
      expect(screen.getByLabelText("Selected files").textContent).toBe(
        "report.CSV, other.CSV, windows.csv"
      )
    )
    expect(onFilesAdded).toHaveBeenCalledExactlyOnceWith(files)
  })

  it("rejects unsupported files and explains the rejection", async () => {
    const file = new File(["executable"], "program.exe", {
      type: "application/x-msdownload",
    })
    const onFilesAdded = vi.fn()
    const { container } = render(<Attachments onFilesAdded={onFilesAdded} />)

    fireEvent.change(filePicker(container), { target: { files: [file] } })

    expect(
      await screen.findByText("Unsupported attachment: program.exe")
    ).toBeTruthy()
    expect(onFilesAdded).not.toHaveBeenCalled()
    expect(screen.getByLabelText("Selected files").textContent).toBe("")
  })

  it("asks for a CSV when Excel files are picked or dropped", async () => {
    const message =
      "Excel files aren't supported. Save it as a CSV and try again."
    const xls = new File(["cells"], "budget.xls", {
      type: "application/vnd.ms-excel",
    })
    const xlsx = new File(["cells"], "Budget.XLSX", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
    const executable = new File(["executable"], "program.exe")
    const onFilesAdded = vi.fn()
    const { container } = render(<Attachments onFilesAdded={onFilesAdded} />)

    fireEvent.change(filePicker(container), {
      target: { files: [xls, executable] },
    })
    expect(await screen.findByText(message)).toBeTruthy()
    expect(
      await screen.findByText("Unsupported attachment: program.exe")
    ).toBeTruthy()

    act(() => toast.dismiss())
    await waitFor(() => expect(screen.queryByText(message)).toBeNull())
    fireEvent.drop(document.body, {
      dataTransfer: {
        files: [xlsx],
        items: [{ kind: "file", type: xlsx.type, getAsFile: () => xlsx }],
        types: ["Files"],
      },
    })
    expect(await screen.findByText(message)).toBeTruthy()
    expect(onFilesAdded).not.toHaveBeenCalled()
  })

  it("adds a document drop once and applies the same file validation", async () => {
    const existing = new File(["notes"], "notes.txt", { type: "text/plain" })
    const pdf = new File(["%PDF-1.7"], "report.pdf", {
      type: "application/pdf",
    })
    const executable = new File(["executable"], "program.exe", {
      type: "application/x-msdownload",
    })
    const onFilesAdded = vi.fn()
    render(
      <Attachments initialFiles={[existing]} onFilesAdded={onFilesAdded} />
    )

    fireEvent.drop(document.body, {
      dataTransfer: {
        files: [pdf],
        items: [{ kind: "file", type: pdf.type, getAsFile: () => pdf }],
        types: ["Files"],
      },
    })
    await waitFor(() =>
      expect(screen.getByLabelText("Selected files").textContent).toBe(
        "notes.txt, report.pdf"
      )
    )
    expect(onFilesAdded).toHaveBeenCalledExactlyOnceWith([pdf])

    fireEvent.drop(document.body, {
      dataTransfer: {
        files: [executable],
        items: [
          { kind: "file", type: executable.type, getAsFile: () => executable },
        ],
        types: ["Files"],
      },
    })
    expect(
      await screen.findByText("Unsupported attachment: program.exe")
    ).toBeTruthy()
    expect(screen.getByLabelText("Selected files").textContent).toBe(
      "notes.txt, report.pdf"
    )
    expect(onFilesAdded).toHaveBeenCalledTimes(1)
  })

  it("requires authentication before exposing a file picker", async () => {
    const onFileUpload = vi.fn()
    const { container } = render(
      <ButtonFileUpload
        files={[]}
        onFileUpload={onFileUpload}
        isUserAuthenticated={false}
        model="vision-model"
      />
    )

    expect(container.querySelector('input[type="file"]')).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Add files" }))
    expect(await screen.findByText("Sign in to start chatting")).toBeTruthy()
    expect(onFileUpload).not.toHaveBeenCalled()
  })

  it("explains when the selected model does not support files", async () => {
    const onFileUpload = vi.fn()
    const { container } = render(
      <ButtonFileUpload
        files={[]}
        onFileUpload={onFileUpload}
        isUserAuthenticated
        model="text-model"
      />
    )

    expect(container.querySelector('input[type="file"]')).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Add files" }))
    expect(await screen.findByText(/This model can't read files/)).toBeTruthy()
    expect(onFileUpload).not.toHaveBeenCalled()
  })
})
