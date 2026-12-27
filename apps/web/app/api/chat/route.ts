import { ChatRequestError } from "@/lib/api"
import { authenticateRequest } from "@/lib/auth/authenticate-request"
import { maybeGenerateTitle } from "@/lib/chat-store/chats/generate-title"
import { loadChatMessages } from "@/lib/chat-store/messages/load"
import { getFeatures } from "@/lib/features"
import { getTextFromParts } from "@/lib/message-utils"
import { getModelInfo } from "@/lib/models"
import {
  getConnectorConnections,
  getConnectorTools,
} from "@/lib/tools/connectors"
import { getExaTools } from "@/lib/tools/exa"
import {
  annotateImageAttachmentUrls,
  getImageGenerationTool,
} from "@/lib/tools/image-generation"
import { retrieveUserMemories, storeUserMemories } from "@/lib/tools/mem0"
import { consumeDailyUsage } from "@/lib/usage"
import { createOpenRouter } from "@openrouter/ai-sdk-provider"
import {
  APICallError,
  convertToModelMessages,
  createIdGenerator,
  InvalidToolInputError,
  NoSuchToolError,
  smoothStream,
  stepCountIs,
  streamText,
  type StreamTextTransform,
  type ToolSet,
} from "ai"
import { after } from "next/server"
import { authorizeChat } from "./api"
import { loadAttachments } from "./attachments"
import { parseChatRequest, resolveConversation } from "./conversation"
import { saveChatMessages } from "./db"
import { loadProjectContext } from "./project-context"
import { createSystemPrompt } from "./system-prompt"
import { createErrorResponse, extractErrorMessage } from "./utils"

export const maxDuration = 120

const generateMessageId = createIdGenerator({ prefix: "msg", size: 16 })

export async function POST(req: Request) {
  try {
    const { userId, supabase } = await authenticateRequest()
    if (!userId || !supabase) {
      return Response.json({ error: "Unauthorized" }, { status: 401 })
    }

    const request = await parseChatRequest(req)
    if (request instanceof Response) return request

    const {
      message,
      trigger,
      messageId,
      chatId,
      model,
      enableSearch,
      enableImageGen,
      disabledConnectors,
      memoryEnabled,
    } = request

    const modelConfig = await getModelInfo(model)
    if (!modelConfig) {
      return Response.json(
        { error: "This model is no longer available. Choose another model." },
        { status: 400 }
      )
    }

    const { apiKey, quota } = await authorizeChat({ supabase, userId, model })

    const userPrompt = getTextFromParts(message?.parts)

    const features = getFeatures()
    const connectorsAvailable =
      Boolean(modelConfig.tools) && features.connectors.length > 0
    const chatPromise = supabase
      .from("chats")
      .select("composio_session_id, project_id, public")
      .eq("id", chatId)
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) {
          throw new ChatRequestError(
            503,
            "Couldn't load the chat. Please try again.",
            { cause: error }
          )
        }
        if (!data) {
          throw new ChatRequestError(404, "Chat not found.")
        }
        return data
      })
    const [chat, connections, history, projectContext, memoryContext] =
      await Promise.all([
        chatPromise,
        connectorsAvailable
          ? getConnectorConnections(userId).catch((error) => {
              console.error("Failed to fetch connector connections:", error)
              return []
            })
          : [],
        loadChatMessages(supabase, chatId),
        chatPromise.then(({ project_id, public: isPublic }) =>
          project_id
            ? loadProjectContext({
                supabase,
                projectId: project_id,
                userId,
                isPublic,
              })
            : null
        ),
        chatPromise.then(({ project_id }) =>
          !project_id && memoryEnabled && features.hasMemory
            ? retrieveUserMemories(userPrompt, userId)
            : undefined
        ),
      ])

    // Connected toolkits are on by default; the client only sends opt-outs,
    // so the enabled list is always derived from the user's real connections.
    const enabledToolkits = connections
      .filter(
        ({ toolkit }) =>
          features.connectors.includes(toolkit) &&
          !disabledConnectors?.includes(toolkit)
      )
      .map(({ toolkit }) => toolkit)

    const searchEnabled = Boolean(
      enableSearch && modelConfig.tools && features.hasWebSearch
    )
    const shouldLoadConnectors = Boolean(
      enabledToolkits.length > 0 && connectorsAvailable
    )
    // Defaults on when the client doesn't send the flag.
    const imageGenEnabled = Boolean(
      enableImageGen !== false &&
      modelConfig.tools &&
      features.hasImageGeneration
    )

    const connectorResult = shouldLoadConnectors
      ? await getConnectorTools(
          userId,
          enabledToolkits,
          chat.composio_session_id
        )
      : { tools: {}, sessionId: chat.composio_session_id }
    const connectorsEnabled = Object.keys(connectorResult.tools).length > 0

    const sessionPersistencePromise =
      connectorResult.sessionId &&
      connectorResult.sessionId !== chat.composio_session_id
        ? supabase
            .from("chats")
            .update({ composio_session_id: connectorResult.sessionId })
            .eq("id", chatId)
            .eq("user_id", userId)
            .then(({ error }) => {
              if (error)
                console.error("Failed to save Composio session ID:", error)
            })
        : Promise.resolve()

    const tools: ToolSet = {
      ...(searchEnabled ? getExaTools() : {}),
      ...connectorResult.tools,
      ...(imageGenEnabled
        ? getImageGenerationTool({ supabase, userId, chatId })
        : {}),
    }

    const systemPrompt = createSystemPrompt({
      enableSearch: searchEnabled,
      enableConnectors: connectorsEnabled,
      enableImageGeneration: imageGenEnabled,
      memoryContext,
      projectInstructions: projectContext?.instructions,
      hasProjectFiles: Boolean(projectContext?.reference),
    })

    const [, conversation] = await Promise.all([
      sessionPersistencePromise,
      resolveConversation({ history, message, trigger, messageId, tools }),
    ])
    if (projectContext && conversation.some(({ role }) => role === "system")) {
      return Response.json(
        { error: "Project instructions must be set through the project." },
        { status: 400 }
      )
    }

    // Edits look up the saved URL, so note it before attachments get temporary links.
    const modelConversation = await loadAttachments({
      supabase,
      chatId,
      userId,
      messages: imageGenEnabled
        ? annotateImageAttachmentUrls(conversation)
        : conversation,
    })
    const modelMessages = await convertToModelMessages(modelConversation)
    if (projectContext?.reference)
      modelMessages.unshift(projectContext.reference)
    await consumeDailyUsage(userId, quota)

    const result = streamText({
      abortSignal: req.signal,
      experimental_transform: [
        preserveToolInputErrors,
        smoothStream({ delayInMs: 10, chunking: "word" }),
      ],
      model: createOpenRouter({
        apiKey: apiKey ?? process.env.OPENROUTER_API_KEY,
      }).chat(modelConfig.id.slice("openrouter:".length)),
      system: systemPrompt,
      messages: modelMessages,
      tools,
      stopWhen: stepCountIs(10),
      onError: ({ error }) => {
        // Provider errors can include the full prompt and attachments.
        console.error(
          "Chat streaming error:",
          APICallError.isInstance(error) ? error.statusCode : undefined
        )
      },
    })

    return result.toUIMessageStreamResponse({
      originalMessages: conversation,
      generateMessageId,
      messageMetadata: ({ part }) =>
        part.type === "start" ? { model } : undefined,
      onFinish: async ({
        messages: allMessages,
        isAborted,
        outcome,
        finishReason,
      }) => {
        if (
          req.signal.aborted ||
          isAborted ||
          outcome.status !== "completed" ||
          !finishReason ||
          finishReason === "error"
        )
          return
        if (allMessages.length > 0) {
          // A follow-up can arrive as soon as the stream closes.
          await saveChatMessages(
            supabase,
            chatId,
            allMessages,
            model,
            req.signal
          )
          after(async () => {
            await Promise.all([
              memoryContext !== undefined
                ? storeUserMemories(allMessages, userId)
                : Promise.resolve(),
              maybeGenerateTitle(supabase, chatId, allMessages).catch((err) => {
                console.error("Failed to generate chat title:", err)
              }),
            ])
          })
        }
      },
      onError: (error: unknown) => {
        if (NoSuchToolError.isInstance(error)) {
          return "The model tried to call an unknown tool. Please try again."
        }
        if (InvalidToolInputError.isInstance(error)) {
          return "The model called a tool with invalid arguments. Please try again."
        }

        return projectContext
          ? "Couldn't generate a reply. Please try again."
          : extractErrorMessage(error)
      },
    })
  } catch (err: unknown) {
    console.error("Error in /api/chat:", err)
    return createErrorResponse(err)
  }
}

const preserveToolInputErrors: StreamTextTransform<ToolSet> = () => {
  // The SDK emits a stringified error after the original invalid tool call.
  const inputErrors = new Map<string, unknown>()

  return new TransformStream({
    transform(part, controller) {
      if (part.type === "tool-call" && part.invalid && !part.providerExecuted) {
        inputErrors.set(part.toolCallId, part.error)
      }

      if (part.type === "tool-error") {
        const inputError = inputErrors.get(part.toolCallId)
        inputErrors.delete(part.toolCallId)
        if (inputError !== undefined) {
          controller.enqueue({ ...part, error: inputError })
          return
        }
      }

      controller.enqueue(part)
    },
  })
}
