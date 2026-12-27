"use client"

import { PopoverContent } from "@/components/ui/popover"
import { TooltipContent } from "@/components/ui/tooltip"
import { useModelCatalog } from "@/lib/model-store/provider"
import {
  ALLOWED_FILE_TYPES,
  EXCEL_FILE_ERROR,
  isExcelFile,
  TEXT_ATTACHMENT_FORMATS,
} from "@niro/shared/uploads"
import { FileArrowDown, Paperclip } from "@phosphor-icons/react"
import {
  FileInput,
  FileInputDropzone,
  FileInputTrigger,
  type FileInputController,
} from "@ui-sdk/react/file-input"
import { Popover, PopoverTrigger } from "@ui-sdk/react/popover"
import { toast } from "@ui-sdk/react/toast"
import { Tooltip, TooltipTrigger } from "@ui-sdk/react/tooltip"
import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { PopoverContentAuth } from "./popover-content-auth"
import { RoundButton } from "./round-button"

// Extensions too, because some systems report a CSV with no type or a generic one.
const ACCEPTED_FILES = [
  ...ALLOWED_FILE_TYPES,
  ...TEXT_ATTACHMENT_FORMATS.flatMap(({ extensions }) => extensions),
]

type ButtonFileUploadProps = {
  controller?: FileInputController
  files: File[]
  onFileUpload: (files: File[]) => void
  isUserAuthenticated: boolean
  model: string
}

export function ButtonFileUpload({
  controller,
  files,
  onFileUpload,
  isUserAuthenticated,
  model,
}: ButtonFileUploadProps): React.JSX.Element {
  const { models } = useModelCatalog()
  const acceptsFiles = models.find(({ id }) => id === model)?.vision

  const button = (
    <RoundButton aria-label="Add files">
      <Paperclip aria-hidden />
    </RoundButton>
  )

  if (!acceptsFiles || !isUserAuthenticated) {
    return (
      <Popover>
        <Tooltip>
          <TooltipTrigger render={<PopoverTrigger render={button} />} />
          <TooltipContent>Add files</TooltipContent>
        </Tooltip>
        {acceptsFiles ? (
          <PopoverContentAuth />
        ) : (
          <PopoverContent side="top" align="start" className="p-2 text-sm">
            {"This model can't read files. Choose another model to add them."}
          </PopoverContent>
        )}
      </Popover>
    )
  }

  return (
    <FileInput
      aria-label="Files"
      controller={controller}
      multiple
      accept={ACCEPTED_FILES}
      value={files}
      onValueChange={(_, { added }) => onFileUpload(added)}
      onReject={(rejected) =>
        showRejectedFiles(rejected.map(({ file }) => file.name))
      }
    >
      <Tooltip>
        <TooltipTrigger render={<FileInputTrigger render={button} />} />
        <TooltipContent>Add files</TooltipContent>
      </Tooltip>
      <PageDropzone />
    </FileInput>
  )
}

function showRejectedFiles(names: string[]): void {
  if (names.some(isExcelFile)) toast.error(EXCEL_FILE_ERROR)
  const others = names.filter((name) => !isExcelFile(name))
  if (others.length > 0) {
    toast.error(`Unsupported attachment: ${others.join(", ")}`)
  }
}

function PageDropzone(): React.ReactNode {
  // The server has no body to render into, so the overlay waits for the browser.
  const [body, setBody] = useState<HTMLElement>()
  useEffect(() => setBody(document.body), [])
  if (!body) return null

  return createPortal(
    <FileInputDropzone
      target="document"
      className="bg-background/80 fixed inset-0 z-100 hidden items-center justify-center backdrop-blur-sm data-dragging:flex"
    >
      <div className="border-input bg-background flex flex-col items-center rounded-lg border border-dashed p-8 text-center">
        <FileArrowDown aria-hidden className="text-muted-foreground size-8" />
        <p className="mt-3 text-lg font-medium">Drop files here</p>
        <p className="text-muted-foreground text-sm">
          Let go to add them to your message.
        </p>
      </div>
    </FileInputDropzone>,
    body
  )
}
