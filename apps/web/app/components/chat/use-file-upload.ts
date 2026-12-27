import {
  FileUploadLimitError,
  uploadAttachment,
  type Attachment,
} from "@/lib/file-handling"
import { toast } from "@/lib/toast"
import { useCallback, useRef, useState } from "react"
import { showUsageLimitToast } from "./usage-limit-notice"

export function useFileUpload() {
  const [files, setFiles] = useState<File[]>([])
  const [uploadFailure, setUploadFailure] = useState<{
    file: File
    message: string
  }>()
  const uploaded = useRef(
    new WeakMap<File, { chatId: string; attachment: Attachment }>()
  )

  const handleFileUploads = useCallback(
    async (chatId: string) => {
      const attachments: Attachment[] = []
      setUploadFailure(undefined)
      for (const file of files) {
        const saved = uploaded.current.get(file)
        if (saved?.chatId === chatId) {
          attachments.push(saved.attachment)
          continue
        }
        try {
          const attachment = await uploadAttachment(file, chatId)
          uploaded.current.set(file, { chatId, attachment })
          attachments.push(attachment)
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Upload failed"
          setUploadFailure({ file, message })
          if (error instanceof FileUploadLimitError)
            showUsageLimitToast(error.notice)
          else toast({ title: message, status: "error" })
          return null
        }
      }
      setFiles((pending) => pending.filter((file) => !files.includes(file)))
      return attachments
    },
    [files]
  )

  const handleFileUpload = useCallback((added: File[]) => {
    setFiles((pending) => [...pending, ...added])
  }, [])

  const handleFileRemove = useCallback((file: File) => {
    setFiles((pending) => pending.filter((candidate) => candidate !== file))
    setUploadFailure((current) =>
      current?.file === file ? undefined : current
    )
  }, [])

  return {
    files,
    uploadFailure,
    handleFileUploads,
    handleFileUpload,
    handleFileRemove,
  }
}
