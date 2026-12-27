import { allFeatures } from "@/__tests__/features"
import "@/__tests__/ui-sdk-setup"
import ProjectPage from "@/app/(app)/p/[projectId]/page"
import { ProjectList } from "@/app/components/layout/sidebar/sidebar-project"
import type { Chat } from "@/lib/chat-store/types"
import { createClient as createBrowserClient } from "@/lib/supabase/client"
import { createClient as createServerClient } from "@/lib/supabase/server"
import { TanstackQueryProvider } from "@/lib/tanstack-query/tanstack-query-provider"
import type { Database, Tables } from "@niro/shared/database.types"
import { createClient } from "@supabase/supabase-js"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, expect, it, vi } from "vitest"

const app = vi.hoisted(() => ({
  chatId: null as string | null,
  history: [] as unknown[],
  startSession: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`Redirected to ${path}`)
  },
  usePathname: () => "/p/project-garden",
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }))
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))
vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ user: { id: "user-1" }, features: allFeatures }),
}))
vi.mock("@/lib/chat-store/active-chat/provider", () => ({
  useActiveChat: () => ({ chatId: app.chatId }),
}))
vi.mock("@/lib/chat-store/chats/provider", () => ({
  useChats: () => ({
    history: app.history,
    updateTitle: vi.fn(),
    deleteChat: vi.fn(),
  }),
}))
vi.mock("@/app/components/layout/layout-app", () => ({
  LayoutApp: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}))
vi.mock("@/app/components/chat/use-chat-session", () => ({
  useChatSession: (options: { projectId?: string }) => {
    app.startSession(options)
    return {
      conversation: { messages: [], projectId: options.projectId },
      composer: { value: "Draft for the garden" },
      lifecycle: { chatId: app.chatId },
    }
  },
}))
vi.mock("@/app/components/chat/conversation", () => ({
  Conversation: ({ projectId }: { projectId?: string }) => (
    <section aria-label="Conversation">{projectId}</section>
  ),
}))
vi.mock("@/app/components/chat-input/chat-input", () => ({
  ChatInput: ({ value }: { value: string }) => (
    <textarea aria-label="Message" value={value} readOnly />
  ),
}))

const garden: Tables<"projects"> = {
  id: "project-garden",
  name: "Garden",
  user_id: "user-1",
  instructions: "",
  created_at: "2026-11-01T12:00:00Z",
}
const chat: Chat = {
  id: "chat-1",
  title: "Soil test",
  project_id: garden.id,
  public: false,
  user_id: "user-1",
  created_at: "2026-11-18T12:00:00Z",
  updated_at: null,
  model: null,
  composio_session_id: null,
}

const requestDatabase = vi.fn<typeof fetch>()

async function answerWithOwnProject(
  input: RequestInfo | URL,
  init?: RequestInit
) {
  const { searchParams } = new URL(String(input))
  const isOwnProject =
    searchParams.get("id") === `eq.${garden.id}` &&
    [null, `eq.${garden.user_id}`].includes(searchParams.get("user_id"))
  if (!isOwnProject) {
    return Response.json(
      { code: "PGRST116", message: "No rows" },
      { status: 406 }
    )
  }
  const change = init?.method === "PATCH" ? JSON.parse(String(init.body)) : {}
  return Response.json({ ...garden, ...change })
}

function connectToDatabase(userId: string | null) {
  const client = createClient<Database>(
    "https://project.supabase.test",
    "test-key",
    { global: { fetch: requestDatabase } }
  )
  const data = userId ? { claims: { sub: userId } } : null
  Object.assign(client.auth, { getClaims: async () => ({ data, error: null }) })
  vi.mocked(createBrowserClient).mockReturnValue(client)
  vi.mocked(createServerClient).mockResolvedValue(client)
}

async function openProject() {
  const page = await ProjectPage({
    params: Promise.resolve({ projectId: garden.id }),
  })
  return render(
    <>
      {page}
      <ProjectList projects={[garden]} isError={false} />
    </>,
    { wrapper: TanstackQueryProvider }
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  app.chatId = null
  app.history = []
  requestDatabase.mockImplementation(answerWithOwnProject)
  connectToDatabase("user-1")
})

it.each([
  { visitor: "someone signed out", userId: null },
  { visitor: "someone else", userId: "user-2" },
])("sends $visitor home", async ({ userId }) => {
  connectToDatabase(userId)
  await expect(openProject()).rejects.toThrow("Redirected to /")
})

it("shows the project's own chats under its message box", async () => {
  app.history = [
    chat,
    { ...chat, id: "chat-2", title: "Trip ideas", project_id: null },
    { ...chat, id: "chat-3", title: "Tax return", project_id: "project-taxes" },
  ]
  await openProject()
  expect(screen.getByRole("heading", { name: "Garden", level: 1 })).toBeTruthy()
  expect(screen.getByRole("heading", { name: "Recent chats" })).toBeTruthy()
  expect(
    screen.getByRole("link", { name: /Soil test/ }).getAttribute("href")
  ).toBe("/c/chat-1")
  expect(screen.queryByRole("link", { name: /Trip ideas/ })).toBeNull()
  expect(screen.queryByRole("link", { name: /Tax return/ })).toBeNull()
  expect(screen.getByRole("button", { name: "Project context" })).toBeTruthy()
  expect(
    screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Message" }).value
  ).toBe("Draft for the garden")
  expect(app.startSession).toHaveBeenCalledWith(
    expect.objectContaining({ projectId: garden.id, initialMessages: [] })
  )
})

it("says when a project has no chats", async () => {
  await openProject()
  expect(screen.getByText("No chats yet")).toBeTruthy()
  expect(screen.queryByText("Recent chats")).toBeNull()
  expect(screen.queryByRole("region", { name: "Conversation" })).toBeNull()
})

it("replaces the project overview with the conversation once a chat starts", async () => {
  app.history = [chat]
  const { rerender } = await openProject()
  app.chatId = "chat-new"
  rerender(
    await ProjectPage({ params: Promise.resolve({ projectId: garden.id }) })
  )
  expect(
    (await screen.findByRole("region", { name: "Conversation" })).textContent
  ).toBe(garden.id)
  await waitFor(() =>
    expect(screen.queryByRole("heading", { name: "Garden" })).toBeNull()
  )
  expect(screen.queryByText("Recent chats")).toBeNull()
  expect(screen.getAllByRole("textbox", { name: "Message" })).toHaveLength(1)
})

it("shows a new project name in the heading as soon as it is renamed", async () => {
  await openProject()
  requestDatabase.mockReturnValue(new Promise(() => {}))
  fireEvent.click(screen.getByRole("button", { name: "Actions for Garden" }))
  fireEvent.click(await screen.findByRole("menuitem", { name: "Rename" }))
  const input = await screen.findByRole("textbox", { name: "Project name" })
  fireEvent.input(input, { target: { value: "Allotment" } })
  fireEvent.keyDown(input, { key: "Enter" })
  expect(await screen.findByRole("heading", { name: "Allotment" })).toBeTruthy()
})
