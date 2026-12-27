import "@/__tests__/ui-sdk-setup"
import { MessageUser } from "@/app/components/chat/message-user"
import { DialogPublish } from "@/app/components/layout/dialog-publish"
import Article from "@/app/share/[chatId]/article"
import { fireEvent, render, screen } from "@testing-library/react"
import { expect, it, vi } from "vitest"

// Messages are saved as written, so every place that shows one has to make it safe.
const message = [
  "Is this safe?",
  "<script>alert(1)</script>",
  '<img src="x" onerror="alert(1)">',
  '<svg onload="alert(1)"></svg>',
  '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
  '<a href="javascript:alert(1)">link</a>',
  "[link](javascript:alert(1))",
  "That was all.",
].join("\n\n")

vi.mock("@/lib/chat-store/active-chat/provider", () => ({
  useActiveChat: () => ({ chatId: "one" }),
}))
vi.mock("@/lib/chat-store/chats/provider", () => ({
  useChats: () => ({
    chats: [{ id: "one", title: "Budget", public: false, project_id: null }],
    refresh: async () => {},
  }),
}))
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () => ({
            limit: async () => ({ data: [{ content: message }] }),
          }),
        }),
      }),
    }),
  }),
}))

function findExecutableElements(): string[] {
  return [...document.body.querySelectorAll("*")]
    .filter(
      (element) =>
        element.matches("script, iframe, object, embed") ||
        [...element.attributes].some(
          ({ name, value }) =>
            name.startsWith("on") || /^\s*javascript:/i.test(value)
        )
    )
    .map((element) => element.outerHTML)
}

it("recognizes a message that could run code", () => {
  render(<div dangerouslySetInnerHTML={{ __html: message }} />)
  expect(findExecutableElements()).toHaveLength(5)
})

it("shows a message in the chat without running it", async () => {
  render(
    <MessageUser
      id="one"
      copied={false}
      copyToClipboard={vi.fn()}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
    >
      {message}
    </MessageUser>
  )
  expect(await screen.findByText("Is this safe?")).toBeTruthy()
  expect(screen.getByText("That was all.")).toBeTruthy()
  expect(findExecutableElements()).toEqual([])
})

it.each([
  ["a message", [{ type: "text", text: message }]],
  ["an older message without parts", null],
])("shows %s on a shared page without running it", async (_name, parts) => {
  render(
    <Article
      date="2026-12-01T00:00:00Z"
      title="Budget"
      subtitle="A conversation in Niro"
      messages={[{ id: 1, role: "user", content: message, parts }]}
    />
  )
  expect(await screen.findByText("Is this safe?")).toBeTruthy()
  expect(screen.getByText("That was all.")).toBeTruthy()
  expect(findExecutableElements()).toEqual([])
})

it("previews a message as plain text before publishing", async () => {
  render(<DialogPublish />)
  fireEvent.click(screen.getByRole("button", { name: "Share chat" }))
  const preview = await screen.findByText(/Is this safe\?/)
  expect(preview.textContent).toBe(message)
  expect(findExecutableElements()).toEqual([])
})

it("preserves type parameters and avoids external image loads when sharing", () => {
  const { container } = render(
    <Article
      date="2026-12-01T00:00:00Z"
      title="Budget"
      subtitle="A conversation in Niro"
      messages={[
        { id: 1, role: "user", content: "Array<string>", parts: null },
        {
          id: 2,
          role: "assistant",
          content: "![Chart](https://images.example.org/chart.png)",
          parts: null,
        },
      ]}
    />
  )
  expect(screen.getByText("Array<string>")).toBeTruthy()
  expect(container.querySelector("img")).toBeNull()
  expect(
    screen.getByRole("link", { name: /images\.example\.org/ })
  ).toBeTruthy()
})
