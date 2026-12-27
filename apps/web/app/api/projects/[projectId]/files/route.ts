import { extname } from "node:path"
import { authenticateRequest } from "@/lib/auth/authenticate-request"
import {
  MAX_PROJECT_FILE_NAME_LENGTH,
  MAX_PROJECT_FILES,
  MAX_PROJECT_PDF_FILE_SIZE_BYTES,
  MAX_PROJECT_TEXT_FILE_SIZE_BYTES,
  PROJECT_FILE_METADATA_COLUMNS,
  PROJECT_PDF_EXTENSION,
  PROJECT_PDF_MEDIA_TYPE,
} from "@/lib/projects/files"
import { decodeTextAttachment } from "@/lib/text-attachments"
import {
  EXCEL_FILE_ERROR,
  isExcelFile,
  TEXT_ATTACHMENT_FORMATS,
} from "@niro/shared/uploads"
import { z } from "zod"

const projectParams = z.object({ projectId: z.guid() })
const pdfSignature = Buffer.from("%PDF-")

type RouteContext = { params: Promise<z.infer<typeof projectParams>> }

export async function GET(
  _req: Request,
  { params }: RouteContext
): Promise<Response> {
  const { userId, supabase } = await authenticateRequest()
  if (!userId || !supabase) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }

  const parsed = projectParams.safeParse(await params)
  if (!parsed.success) {
    return Response.json({ error: "Invalid project ID" }, { status: 400 })
  }
  const { projectId } = parsed.data

  const { data: project, error: projectError } = await supabase
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("user_id", userId)
    .maybeSingle()
  if (projectError) {
    return Response.json({ error: "Failed to load project" }, { status: 500 })
  }
  if (!project) {
    return Response.json({ error: "Project not found" }, { status: 404 })
  }

  const { data: files, error } = await supabase
    .from("project_files")
    .select(PROJECT_FILE_METADATA_COLUMNS)
    .eq("project_id", projectId)
    .order("created_at")
  if (error) {
    return Response.json(
      { error: "Failed to load project files" },
      { status: 500 }
    )
  }

  return Response.json(files, {
    headers: { "Cache-Control": "private, no-store" },
  })
}

export async function POST(
  req: Request,
  { params }: RouteContext
): Promise<Response> {
  const { userId, supabase } = await authenticateRequest()
  if (!userId || !supabase) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }

  const parsed = projectParams.safeParse(await params)
  if (!parsed.success) {
    return Response.json({ error: "Invalid project ID" }, { status: 400 })
  }
  const { projectId } = parsed.data

  const { data: project, error: projectError } = await supabase
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("user_id", userId)
    .maybeSingle()
  if (projectError) {
    return Response.json({ error: "Failed to load project" }, { status: 500 })
  }
  if (!project) {
    return Response.json({ error: "Project not found" }, { status: 404 })
  }

  let formData: FormData
  try {
    formData = await req.formData()
  } catch {
    return Response.json(
      { error: "Expected multipart form data" },
      { status: 400 }
    )
  }
  const file = formData.get("file")
  if (!(file instanceof File) || !file.size) {
    return Response.json({ error: "Choose a nonempty file" }, { status: 400 })
  }
  if (
    !file.name.trim() ||
    [...file.name].length > MAX_PROJECT_FILE_NAME_LENGTH ||
    /\p{Cc}/u.test(file.name)
  ) {
    return Response.json({ error: "Invalid filename" }, { status: 400 })
  }

  const extension = extname(file.name).toLowerCase()
  const textFormat = TEXT_ATTACHMENT_FORMATS.find(({ extensions }) =>
    extensions.some((candidate) => candidate === extension)
  )
  const mediaType =
    textFormat?.mime ??
    (extension === PROJECT_PDF_EXTENSION ? PROJECT_PDF_MEDIA_TYPE : undefined)
  if (!mediaType) {
    return Response.json(
      {
        error: isExcelFile(file.name)
          ? EXCEL_FILE_ERROR
          : "File type not supported",
      },
      { status: 400 }
    )
  }

  const sizeLimit = textFormat
    ? MAX_PROJECT_TEXT_FILE_SIZE_BYTES
    : MAX_PROJECT_PDF_FILE_SIZE_BYTES
  if (file.size > sizeLimit) {
    return Response.json(
      { error: `File exceeds the ${sizeLimit / 1024} KB limit` },
      { status: 400 }
    )
  }

  const bytes = Buffer.from(await file.arrayBuffer())
  const isValid = textFormat
    ? decodeTextAttachment(bytes, mediaType) !== undefined
    : bytes.subarray(0, pdfSignature.length).equals(pdfSignature)
  if (!isValid) {
    return Response.json(
      { error: "File content does not match its type" },
      { status: 400 }
    )
  }

  const { data: usedSlots, error: slotError } = await supabase
    .from("project_files")
    .select("slot")
    .eq("project_id", projectId)
  if (slotError) {
    return Response.json(
      { error: "Failed to load project files" },
      { status: 500 }
    )
  }

  const occupiedSlots = new Set(usedSlots.map(({ slot }) => slot))
  const slot = Array.from(
    { length: MAX_PROJECT_FILES },
    (_, index) => index + 1
  ).find((candidate) => !occupiedSlots.has(candidate))
  if (slot === undefined) {
    return Response.json(
      { error: `A project can hold up to ${MAX_PROJECT_FILES} files` },
      { status: 409 }
    )
  }

  const { data: savedFile, error } = await supabase
    .from("project_files")
    .insert({
      project_id: projectId,
      name: file.name,
      media_type: mediaType,
      content: `\\x${bytes.toString("hex")}`,
      slot,
    })
    .select(PROJECT_FILE_METADATA_COLUMNS)
    .single()
  if (error?.code === "23505") {
    return Response.json(
      { error: "The project's files changed. Try uploading again." },
      { status: 409 }
    )
  }
  if (error) {
    return Response.json(
      { error: "Failed to save project file" },
      { status: 500 }
    )
  }

  return Response.json(savedFile, { status: 201 })
}
