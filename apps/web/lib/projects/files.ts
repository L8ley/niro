import { TEXT_ATTACHMENT_FORMATS } from "@niro/shared/uploads"
import { z } from "zod"

export const MAX_PROJECT_INSTRUCTIONS_LENGTH = 4000
export const MAX_PROJECT_FILES = 5
export const MAX_PROJECT_TEXT_FILE_SIZE_BYTES = 64 * 1024
export const MAX_PROJECT_PDF_FILE_SIZE_BYTES = 2 * 1024 * 1024
export const MAX_PROJECT_FILE_NAME_LENGTH = 255
export const PROJECT_PDF_EXTENSION = ".pdf"
export const PROJECT_PDF_MEDIA_TYPE = "application/pdf"
export const PROJECT_FILE_ACCEPT = [
  PROJECT_PDF_EXTENSION,
  ...TEXT_ATTACHMENT_FORMATS.flatMap(({ extensions }) => extensions),
].join(",")

export const PROJECT_FILE_METADATA_COLUMNS =
  "id,name,media_type,size_bytes,created_at"

export const projectFileSchema = z.object({
  id: z.guid(),
  name: z.string().min(1),
  media_type: z.enum([
    PROJECT_PDF_MEDIA_TYPE,
    ...TEXT_ATTACHMENT_FORMATS.map(({ mime }) => mime),
  ]),
  size_bytes: z.number().int().positive(),
  created_at: z.iso.datetime({ offset: true }),
})

export type ProjectFile = z.infer<typeof projectFileSchema>
