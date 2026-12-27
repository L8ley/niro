// @vitest-environment node

import { storeUserMemories } from "@/lib/tools/mem0"
import { addMemories } from "@mem0/vercel-ai-provider"
import type { UIMessage } from "ai"
import { expect, it, vi } from "vitest"

vi.mock("@mem0/vercel-ai-provider", () => ({
  addMemories: vi.fn(),
  retrieveMemories: vi.fn(),
}))

const file = {
  type: "file" as const,
  mediaType: "image/png",
  url: "https://project.supabase.test/storage/v1/object/public/chat-attachments/uploads/photo.png",
}

it("remembers what was said about a file without sending the file", async () => {
  const messages: UIMessage[] = [
    {
      id: "1",
      role: "user",
      parts: [{ type: "text", text: "This is my dog Biscuit" }, file],
    },
    {
      id: "2",
      role: "assistant",
      parts: [{ type: "text", text: "Lovely dog" }],
    },
    { id: "3", role: "user", parts: [file] },
  ]

  await storeUserMemories(messages, "user-1")

  expect(addMemories).toHaveBeenCalledOnce()
  const [sent, options] = vi.mocked(addMemories).mock.calls[0]
  expect(options).toEqual({ user_id: "user-1" })
  expect(JSON.stringify(sent)).toContain("This is my dog Biscuit")
  expect(JSON.stringify(sent)).toContain("Lovely dog")
  expect(JSON.stringify(sent)).not.toContain("photo.png")
})
