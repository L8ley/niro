export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024

export const TEXT_ATTACHMENT_FORMATS = [
  { mime: "text/plain", extensions: [".txt"] },
  { mime: "text/markdown", extensions: [".md", ".markdown"] },
  { mime: "application/json", extensions: [".json"] },
  { mime: "text/csv", extensions: [".csv"] },
] as const

export const ALLOWED_FILE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "application/pdf",
  ...TEXT_ATTACHMENT_FORMATS.map(({ mime }) => mime),
] as const

export const ALLOWED_FILE_TYPE_SET: ReadonlySet<string> = new Set(
  ALLOWED_FILE_TYPES
)

export const EXCEL_FILE_ERROR =
  "Excel files aren't supported. Save it as a CSV and try again."

// Checks the name because Windows can report a CSV as an Excel file.
export function isExcelFile(name: string): boolean {
  return /\.xlsx?$/i.test(name)
}

export interface Attachment {
  url: string
  contentType: string
  name: string
}
