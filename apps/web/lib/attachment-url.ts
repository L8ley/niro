export const CHAT_ATTACHMENTS_BUCKET = "chat-attachments"
export const UPLOAD_DIRECTORY = "uploads"
export const GENERATED_IMAGE_DIRECTORY = "generated"

const STORED_FILE_URL = new RegExp(
  `/storage/v1/object/public/${CHAT_ATTACHMENTS_BUCKET}/` +
    `((?:${UPLOAD_DIRECTORY}|${GENERATED_IMAGE_DIRECTORY})/(?:[\\w-]+/)?[\\w-]+\\.[\\w-]+)$`
)

// Saved messages identify a stored file by its Supabase public URL.
// The bucket is private, so that URL is a stable ID and never loads.
export function getStoredFilePath(url: string): string | undefined {
  return STORED_FILE_URL.exec(url)?.[1]
}

export function getAttachmentSrc(url: string): string {
  const path = getStoredFilePath(url)
  return path ? `/api/attachments/${path}` : url
}
