import { ChatRequestError } from "@/lib/api"
import { safeValidateUIMessages, type ToolSet, type UIMessage } from "ai"
import { z } from "zod"

const chatTriggerSchema = z.enum(["submit-message", "regenerate-message"])

const nonBlankString = z.string().regex(/\S/)
const chatRequestSchema = z
  .object({
    message: z.unknown().optional(),
    trigger: chatTriggerSchema.optional(),
    messageId: nonBlankString.optional(),
    chatId: nonBlankString,
    model: nonBlankString,
    enableSearch: z.boolean().optional(),
    enableImageGen: z.boolean().optional(),
    disabledConnectors: z.array(nonBlankString).optional(),
    memoryEnabled: z.boolean().optional(),
  })
  .refine(
    ({ message, trigger }) =>
      message !== undefined || trigger === "regenerate-message"
  )

export async function parseChatRequest(req: Request) {
  const parsed = chatRequestSchema.safeParse(
    await req.json().catch(() => undefined)
  )
  if (!parsed.success) {
    return Response.json({ error: "Invalid chat request." }, { status: 400 })
  }

  const { message, ...options } = parsed.data
  if (message === undefined) return { ...options, message: undefined }

  const validated = await safeValidateUIMessages({ messages: [message] })
  if (!validated.success || !validated.data[0].id.trim()) {
    return Response.json(
      { error: "Invalid message history", code: "INVALID_MESSAGES" },
      { status: 400 }
    )
  }

  const incoming = validated.data[0]
  if (
    options.trigger !== "regenerate-message" &&
    options.messageId &&
    options.messageId !== incoming.id
  ) {
    return Response.json(
      { error: "Message ID does not match the submitted message." },
      { status: 400 }
    )
  }

  return { ...options, message: incoming }
}

type ResolveConversationOptions = {
  tools: ToolSet
  history: UIMessage[]
  message?: UIMessage
  trigger?: z.infer<typeof chatTriggerSchema>
  messageId?: string
}

export function resolveConversation({
  history,
  message,
  trigger,
  messageId,
  tools,
}: ResolveConversationOptions): Promise<UIMessage[]> {
  const conversation = appendIncoming(
    trigger === "regenerate-message"
      ? truncateForRegenerate(history, messageId)
      : history,
    message
  )

  return validateConversation(conversation, tools)
}

function truncateForRegenerate(
  history: UIMessage[],
  messageId: string | undefined
): UIMessage[] {
  const index = messageId
    ? history.findIndex((m) => m.id === messageId)
    : history.length - 1

  if (index === -1) return history

  return history.slice(
    0,
    history[index].role === "assistant" ? index : index + 1
  )
}

function appendIncoming(
  history: UIMessage[],
  message: UIMessage | undefined
): UIMessage[] {
  if (!message) return history

  const existing = history.findIndex((m) => m.id === message.id)
  return existing === -1
    ? [...history, message]
    : [...history.slice(0, existing), message]
}

type ValidationTools = Parameters<typeof safeValidateUIMessages>[0]["tools"]

async function validateConversation(
  messages: UIMessage[],
  tools: ToolSet
): Promise<UIMessage[]> {
  const validated = await safeValidateUIMessages({
    messages,
    tools: tools as ValidationTools,
  })
  if (validated.success) return validated.data

  console.warn(
    "Tool-aware message validation failed, retrying structure-only:",
    validated.error
  )

  const structural = await safeValidateUIMessages({ messages })
  if (structural.success) return structural.data

  throw new ChatRequestError(400, "Invalid message history", {
    code: "INVALID_MESSAGES",
  })
}
