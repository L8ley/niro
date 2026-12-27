import { addMemories, retrieveMemories } from "@mem0/vercel-ai-provider"
import { convertToModelMessages, isFileUIPart, type UIMessage } from "ai"

type Mem0Prompt = Parameters<typeof addMemories>[0]

const RETRIEVAL_TIMEOUT_MS = 3000

export async function retrieveUserMemories(
  prompt: string,
  userId: string
): Promise<string> {
  try {
    return await Promise.race([
      retrieveMemories(prompt, { user_id: userId }),
      new Promise<string>((_, reject) =>
        setTimeout(
          () => reject(new Error("Memory retrieval timed out")),
          RETRIEVAL_TIMEOUT_MS
        )
      ),
    ])
  } catch (error) {
    console.error("Failed to retrieve memories:", error)
    return ""
  }
}

export async function storeUserMemories(
  messages: UIMessage[],
  userId: string
): Promise<void> {
  // Mem0 rejects the whole conversation when it can't download a file, and
  // chat files are private.
  const messagesWithoutFiles = messages.map((message) => ({
    ...message,
    parts: message.parts.filter((part) => !isFileUIPart(part)),
  }))

  try {
    await addMemories(
      (await convertToModelMessages(messagesWithoutFiles)) as Mem0Prompt,
      { user_id: userId }
    )
  } catch (error) {
    console.error("Failed to store memories:", error)
  }
}
