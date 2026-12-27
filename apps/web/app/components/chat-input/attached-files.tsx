"use client"

import { Button } from "@/components/ui/button"
import { PopoverContent } from "@/components/ui/popover"
import { TooltipContent } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { X } from "@phosphor-icons/react"
import { Popover, PopoverTrigger } from "@ui-sdk/react/popover"
import { Tooltip, TooltipTrigger } from "@ui-sdk/react/tooltip"
import { AnimatePresence, m, useIsPresent } from "motion/react"
import Image from "next/image"
import { useEffect, useState, type ReactNode } from "react"

const CARD_WIDTH_WITH_GAP_PX = 180
const OPEN_AND_CLOSE = { duration: 0.2, ease: "easeOut" } as const
const cardClassName =
  "bg-background border-input hover:bg-accent flex w-full items-center gap-3 rounded-2xl border p-2 pr-3 text-left"

// Two attached files can share a name, size and date, so each file object gets its own key.
const fileKeys = new WeakMap<File, string>()
function getFileKey(file: File): string {
  const key = fileKeys.get(file) ?? crypto.randomUUID()
  fileKeys.set(file, key)
  return key
}

type AttachedFilesProps = {
  files: File[]
  isUploading: boolean
  onFileRemove: (file: File) => void
}

export function AttachedFiles(props: AttachedFilesProps): React.JSX.Element {
  const hasFiles = props.files.length > 0
  return (
    <>
      {hasFiles && props.isUploading && (
        <p role="status" className="px-4 pt-2 text-sm">
          Uploading files…
        </p>
      )}
      <AnimatePresence initial={false}>
        {hasFiles && <FileStrip key="files" {...props} />}
      </AnimatePresence>
    </>
  )
}

function FileStrip({ files, isUploading, onFileRemove }: AttachedFilesProps) {
  // While the strip closes it still holds the last files it was given.
  const isPresent = useIsPresent()
  const attached = isPresent ? files : []

  return (
    <m.div
      className="overflow-hidden"
      initial={{ height: 0 }}
      animate={{ height: "auto" }}
      exit={{ height: 0 }}
      transition={OPEN_AND_CLOSE}
    >
      <ul
        aria-label="Attached files"
        className="flex overflow-x-auto px-3 pt-2"
      >
        <AnimatePresence initial={false}>
          {attached.map((file) => (
            <FileCard
              key={getFileKey(file)}
              file={file}
              isUploading={isUploading}
              onRemove={() => onFileRemove(file)}
            />
          ))}
        </AnimatePresence>
      </ul>
    </m.div>
  )
}

type FileCardProps = {
  file: File
  isUploading: boolean
  onRemove: () => void
}

function FileCard({ file, isUploading, onRemove }: FileCardProps) {
  const isPresent = useIsPresent()

  return (
    <m.li
      className="shrink-0 overflow-x-clip"
      initial={{ width: 0 }}
      animate={{ width: CARD_WIDTH_WITH_GAP_PX }}
      exit={{ width: 0 }}
      transition={OPEN_AND_CLOSE}
    >
      <div className="relative w-43">
        {file.type.startsWith("image/") ? (
          <ImageCard file={file} />
        ) : (
          <div className={cardClassName}>
            <FileDetails file={file}>
              <span className="truncate">{getExtension(file.name)}</span>
            </FileDetails>
          </div>
        )}
        {isPresent && (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  size="icon"
                  aria-label={`Remove ${file.name}`}
                  disabled={isUploading}
                  focusableWhenDisabled
                  onClick={onRemove}
                  className="ring-background absolute -top-1 -right-1 size-6 rounded-full bg-neutral-900 text-white ring-3 hover:bg-neutral-700"
                >
                  <X aria-hidden weight="bold" className="size-3" />
                </Button>
              }
            />
            <TooltipContent>Remove file</TooltipContent>
          </Tooltip>
        )}
      </div>
    </m.li>
  )
}

function ImageCard({ file }: { file: File }) {
  const [previewUrl, setPreviewUrl] = useState<string>()

  useEffect(() => {
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  return (
    <Popover openOnHover>
      <PopoverTrigger
        aria-label={`Preview ${file.name}`}
        className={cn(
          cardClassName,
          "focus-visible:border-ring focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]"
        )}
      >
        <FileDetails file={file}>
          {previewUrl && (
            <Image
              src={previewUrl}
              alt={file.name}
              width={40}
              height={40}
              className="size-full object-cover"
            />
          )}
        </FileDetails>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        aria-label={file.name}
        className="max-h-(--available-height) w-64 overflow-y-auto p-0"
      >
        {previewUrl && (
          <Image
            src={previewUrl}
            alt={file.name}
            width={256}
            height={256}
            className="h-auto w-full"
          />
        )}
      </PopoverContent>
    </Popover>
  )
}

/** `children` fills the square at the start of the card. */
function FileDetails({ file, children }: { file: File; children: ReactNode }) {
  return (
    <>
      <span className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md text-xs">
        {children}
      </span>
      <span className="flex min-w-0 flex-col text-xs">
        <span className="truncate pr-2.5 font-medium">{file.name}</span>
        <span className="text-muted-foreground">
          {(file.size / 1024).toFixed(2)}kB
        </span>
      </span>
    </>
  )
}

function getExtension(name: string): string {
  return name.slice(name.lastIndexOf(".") + 1).toUpperCase()
}
