import "@/__tests__/ui-sdk-setup"
import { HeaderSidebarTrigger } from "@/app/components/layout/header-sidebar-trigger"
import { AppSidebar } from "@/app/components/layout/sidebar/app-sidebar"
import { ProjectList } from "@/app/components/layout/sidebar/sidebar-project"
import { SidebarProvider } from "@/components/ui/sidebar"
import { Toaster } from "@/components/ui/toast"
import type { Chat } from "@/lib/chat-store/types"
import { createClient } from "@/lib/supabase/client"
import type { Database, Tables } from "@niro/shared/database.types"
import { createClient as createSupabaseClient } from "@supabase/supabase-js"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import type { ComponentProps, ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const app = vi.hoisted(() => ({
  pathname: "/",
  push: vi.fn(),
  user: { id: "user-1" } as { id: string } | null,
  chats: {
    chats: [] as unknown[],
    history: [] as unknown[],
    isLoading: false,
  },
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: app.push }),
  usePathname: () => app.pathname,
  useParams: () => ({ chatId: app.pathname.split("/c/")[1] }),
}))
// Stands in for the router: plain clicks navigate, modified clicks open a tab.
vi.mock("next/link", () => ({
  default: ({
    onNavigate,
    onClick,
    prefetch: _prefetch,
    ...props
  }: ComponentProps<"a"> & { onNavigate?: () => void; prefetch?: boolean }) => (
    <a
      {...props}
      onClick={(event) => {
        onClick?.(event)
        event.preventDefault()
        if (!event.metaKey) onNavigate?.()
      }}
    />
  ),
}))
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }))
vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ user: app.user }),
}))
vi.mock("@/lib/chat-store/active-chat/provider", () => ({
  useActiveChat: () => ({ chatId: app.pathname.split("/c/")[1] ?? null }),
}))
vi.mock("@/lib/chat-store/chats/provider", () => ({
  useChats: () => ({ ...app.chats, updateTitle: vi.fn(), deleteChat: vi.fn() }),
}))

type Project = Tables<"projects">

const garden: Project = {
  id: "project-garden",
  name: "Garden",
  user_id: "user-1",
  instructions: "",
  created_at: "2026-11-01T12:00:00Z",
}
const taxes: Project = { ...garden, id: "project-taxes", name: "Taxes" }

const chat: Chat = {
  id: "chat-1",
  title: "Trip ideas",
  project_id: null,
  public: false,
  user_id: "user-1",
  created_at: null,
  updated_at: null,
  model: null,
  composio_session_id: null,
}

let savedProjects: Project[]
const requestDatabase = vi.fn<typeof fetch>()
const requestApi = vi.fn<typeof fetch>()

async function answerFromSavedProjects(
  input: RequestInfo | URL,
  init?: RequestInit
) {
  const { searchParams } = new URL(String(input))
  if (init?.method === "POST") {
    const created = { ...garden, ...JSON.parse(String(init.body)), id: "new" }
    savedProjects = [...savedProjects, created]
    return Response.json(created, { status: 201 })
  }
  if (init?.method === "PATCH") {
    const change = JSON.parse(String(init.body))
    savedProjects = savedProjects.map((project) =>
      searchParams.get("id") === `eq.${project.id}`
        ? { ...project, ...change }
        : project
    )
    return Response.json({ ...garden, ...change })
  }
  return Response.json(
    savedProjects.filter(
      (project) => searchParams.get("user_id") === `eq.${project.user_id}`
    )
  )
}

const databaseFailure = () =>
  Response.json({ message: "Database unavailable" }, { status: 400 })

function savesSentToDatabase() {
  return requestDatabase.mock.calls
    .filter(([, init]) => init?.method !== "GET")
    .map(([url, init]) => ({
      method: init?.method,
      id: new URL(String(url)).searchParams.get("id"),
      body: JSON.parse(String(init?.body)),
    }))
}

const finishPendingWork = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))

function renderApp(children: ReactNode = <AppSidebar />) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  })
  return render(children, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>
        <SidebarProvider>{children}</SidebarProvider>
      </QueryClientProvider>
    ),
  })
}

async function chooseProjectAction(name: string, action: "Rename" | "Delete") {
  fireEvent.click(
    await screen.findByRole("button", { name: `Actions for ${name}` })
  )
  fireEvent.click(await screen.findByRole("menuitem", { name: action }))
}

async function startProjectRename(name: string) {
  await chooseProjectAction(name, "Rename")
  const input = await screen.findByRole<HTMLInputElement>("textbox", {
    name: "Project name",
  })
  await waitFor(() => {
    expect(document.activeElement).toBe(input)
    expect(input.selectionEnd).toBe(name.length)
  })
  expect(input.value).toBe(name)
  return input
}

beforeEach(() => {
  vi.clearAllMocks()
  app.pathname = "/"
  app.user = { id: "user-1" }
  app.chats = { chats: [], history: [], isLoading: false }
  savedProjects = [garden, taxes]
  requestDatabase.mockReset().mockImplementation(answerFromSavedProjects)
  requestApi.mockReset().mockResolvedValue(new Response(null, { status: 204 }))
  vi.stubGlobal("fetch", requestApi)
  vi.mocked(createClient).mockReturnValue(
    createSupabaseClient<Database>(
      "https://project.supabase.test",
      "test-key",
      {
        accessToken: async () => "user-token",
        global: { fetch: requestDatabase },
      }
    )
  )
})
afterEach(() => vi.unstubAllGlobals())

describe("sidebar", () => {
  it("lists chats by date and leaves project chats to their project", () => {
    app.chats.history = [
      chat,
      { ...chat, id: "chat-2", title: "Soil test", project_id: garden.id },
      {
        ...chat,
        id: "chat-3",
        title: "Old recipe",
        updated_at: "2020-05-01T12:00:00Z",
      },
    ]
    renderApp()
    expect(screen.getByRole("heading", { name: "Today" })).toBeTruthy()
    expect(screen.getByRole("heading", { name: "2020" })).toBeTruthy()
    expect(
      screen.getByRole("link", { name: "Trip ideas" }).getAttribute("href")
    ).toBe("/c/chat-1")
    expect(screen.getByRole("link", { name: "Old recipe" })).toBeTruthy()
    expect(screen.queryByRole("link", { name: "Soil test" })).toBeNull()
    expect(screen.queryByText("No chats yet")).toBeNull()
  })

  it("says there are no chats only once they have loaded", () => {
    app.chats.isLoading = true
    const { unmount } = renderApp()
    expect(screen.queryByText("No chats yet")).toBeNull()
    unmount()
    app.chats.isLoading = false
    renderApp()
    expect(screen.getByText("No chats yet")).toBeTruthy()
  })

  it("starts a chat, opens search and links to the policies", async () => {
    renderApp()
    fireEvent.click(screen.getByRole("button", { name: /New Chat/ }))
    expect(app.push).toHaveBeenCalledExactlyOnceWith("/")
    for (const name of ["Terms", "Privacy"]) {
      const link = screen.getByRole("link", { name })
      expect(link.getAttribute("href")).toMatch(/^https:/)
      expect(link.getAttribute("target")).toBe("_blank")
      expect(link.getAttribute("rel")).toContain("noopener")
    }
    fireEvent.click(screen.getByRole("button", { name: "Search history" }))
    expect(await screen.findByRole("dialog", { name: "History" })).toBeTruthy()
  })

  it("opens from the header button on a phone", async () => {
    vi.stubGlobal("innerWidth", 390)
    app.chats.history = [chat]
    renderApp(
      <>
        <HeaderSidebarTrigger />
        <AppSidebar />
      </>
    )
    expect(screen.queryByRole("link", { name: "Trip ideas" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Toggle sidebar" }))
    const drawer = await screen.findByRole("dialog", { name: "Sidebar" })
    expect(
      within(drawer).getByRole("link", { name: "Trip ideas" })
    ).toBeTruthy()
    expect(
      within(drawer).getByRole("button", { name: "New project" })
    ).toBeTruthy()
  })

  describe("the phone drawer", () => {
    const Panel = () => (
      <>
        <HeaderSidebarTrigger />
        <AppSidebar />
      </>
    )

    async function openDrawer() {
      vi.stubGlobal("innerWidth", 390)
      app.pathname = "/c/chat-1"
      app.chats.history = [chat, { ...chat, id: "chat-2", title: "Recipes" }]
      const view = renderApp(<Panel />)
      fireEvent.click(screen.getByRole("button", { name: "Toggle sidebar" }))
      return {
        ...view,
        drawer: within(await screen.findByRole("dialog", { name: "Sidebar" })),
      }
    }

    const expectClosed = () =>
      waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())

    it.each([
      { control: "another chat", role: "link", name: "Recipes" },
      { control: "the open chat", role: "link", name: "Trip ideas" },
      { control: "a project", role: "link", name: "Garden" },
      { control: "New Chat", role: "button", name: "New Chat" },
      { control: "the close button", role: "button", name: "Close sidebar" },
    ])("closes after pressing $control", async ({ role, name }) => {
      const { drawer } = await openDrawer()
      fireEvent.click(await drawer.findByRole(role, { name }))
      await expectClosed()
    })

    it("closes when the page changes some other way", async () => {
      const { rerender } = await openDrawer()
      app.pathname = "/c/chat-2"
      rerender(<Panel />)
      await expectClosed()
    })

    it("stays open when Escape cancels a rename inside it", async () => {
      const { drawer } = await openDrawer()
      fireEvent.click(
        drawer.getByRole("button", { name: "Actions for Recipes" })
      )
      fireEvent.click(await screen.findByRole("menuitem", { name: "Rename" }))
      fireEvent.keyDown(drawer.getByRole("textbox"), { key: "Escape" })
      await finishPendingWork()
      expect(drawer.queryByRole("textbox")).toBeNull()
      expect(screen.getByRole("dialog", { name: "Sidebar" })).toBeTruthy()
    })
  })
})

describe("projects in the sidebar", () => {
  it("lists the signed-in person's projects", async () => {
    savedProjects = [garden, { ...taxes, user_id: "user-2" }]
    renderApp()
    const link = await screen.findByRole("link", { name: "Garden" })
    expect(link.getAttribute("href")).toBe("/p/project-garden")
    expect(screen.queryByRole("link", { name: "Taxes" })).toBeNull()
  })

  it("reports a failed load and asks for nothing while signed out", async () => {
    requestDatabase.mockImplementation(async () => databaseFailure())
    const { unmount } = renderApp()
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Couldn't load projects."
    )
    unmount()

    requestDatabase.mockClear()
    app.user = null
    renderApp()
    await finishPendingWork()
    expect(requestDatabase).not.toHaveBeenCalled()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("creates a project, opens it, and keeps the name when saving fails", async () => {
    renderApp()
    await screen.findByRole("link", { name: "Garden" })
    fireEvent.click(screen.getByRole("button", { name: "New project" }))
    const dialog = within(await screen.findByRole("dialog"))
    const input = dialog.getByRole<HTMLInputElement>("textbox", {
      name: "Project name",
    })
    const submit = dialog.getByRole("button", { name: "Create Project" })
    const form = input.closest("form")
    if (!form) throw new Error("The project name is not in a form")

    fireEvent.input(input, { target: { value: "   " } })
    fireEvent.submit(form)
    await finishPendingWork()
    expect(savesSentToDatabase()).toEqual([])

    fireEvent.input(input, { target: { value: "  Book club " } })
    requestDatabase.mockImplementationOnce(async () => databaseFailure())
    fireEvent.click(submit)
    expect((await dialog.findByRole("alert")).textContent).toBe(
      "Couldn't create your project. Try again."
    )
    expect(input.value).toBe("  Book club ")
    expect(app.push).not.toHaveBeenCalled()

    fireEvent.click(submit)
    await waitFor(() =>
      expect(app.push).toHaveBeenCalledExactlyOnceWith("/p/new")
    )
    expect(savesSentToDatabase().at(-1)?.body).toEqual({
      name: "Book club",
      user_id: "user-1",
    })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(await screen.findByRole("link", { name: "Book club" })).toBeTruthy()
  })

  it("creates one project when the form is submitted twice", async () => {
    const reply = Promise.withResolvers<Response>()
    renderApp()
    fireEvent.click(screen.getByRole("button", { name: "New project" }))
    const input = await screen.findByRole("textbox", { name: "Project name" })
    fireEvent.input(input, { target: { value: "Book club" } })
    const form = input.closest("form")
    if (!form) throw new Error("The project name is not in a form")
    requestDatabase.mockImplementation(() => reply.promise)
    fireEvent.submit(form)
    await screen.findByRole("button", { name: "Creating…" })
    fireEvent.submit(form)
    await act(async () => reply.resolve(databaseFailure()))
    await screen.findByRole("alert")
    expect(savesSentToDatabase()).toHaveLength(1)
  })

  it("forgets a cancelled project and doesn't open one that finishes later", async () => {
    const openDialog = async () => {
      fireEvent.click(screen.getByRole("button", { name: "New project" }))
      return screen.findByRole<HTMLInputElement>("textbox", {
        name: "Project name",
      })
    }
    renderApp()
    await screen.findByRole("link", { name: "Garden" })
    requestDatabase.mockImplementationOnce(async () => databaseFailure())
    fireEvent.input(await openDialog(), { target: { value: "Book club" } })
    fireEvent.click(screen.getByRole("button", { name: "Create Project" }))
    await screen.findByRole("alert")
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())

    const input = await openDialog()
    expect(input.value).toBe("")
    expect(screen.queryByRole("alert")).toBeNull()

    const reply = Promise.withResolvers<void>()
    requestDatabase.mockImplementationOnce(async (...request) => {
      await reply.promise
      return answerFromSavedProjects(...request)
    })
    fireEvent.input(input, { target: { value: "Late project" } })
    fireEvent.click(screen.getByRole("button", { name: "Create Project" }))
    await screen.findByRole("button", { name: "Creating…" })
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    await act(async () => reply.resolve())
    expect(
      await screen.findByRole("link", { name: "Late project" })
    ).toBeTruthy()
    expect(app.push).not.toHaveBeenCalled()
  })

  it("shows a new project name at once and restores the old one if saving fails", async () => {
    const reply = Promise.withResolvers<Response>()
    renderApp(
      <>
        <AppSidebar />
        <Toaster />
      </>
    )
    const input = await startProjectRename("Garden")
    requestDatabase.mockImplementation(async () =>
      (await reply.promise).clone()
    )
    fireEvent.input(input, { target: { value: " Allotment " } })
    fireEvent.keyDown(input, { key: "Enter" })

    expect(await screen.findByRole("link", { name: "Allotment" })).toBeTruthy()
    expect(screen.queryByRole("textbox")).toBeNull()
    await waitFor(() =>
      expect(savesSentToDatabase()).toEqual([
        {
          method: "PATCH",
          id: "eq.project-garden",
          body: { name: "Allotment" },
        },
      ])
    )
    await act(async () => reply.resolve(databaseFailure()))
    expect(await screen.findByRole("link", { name: "Garden" })).toBeTruthy()
    expect(screen.queryByRole("link", { name: "Allotment" })).toBeNull()
    expect(await screen.findByText("Failed to rename project")).toBeTruthy()
  })

  it.each([
    {
      name: "the save button",
      save: () =>
        fireEvent.click(
          screen.getByRole("button", { name: "Save project name" })
        ),
    },
    {
      name: "a press elsewhere",
      save: () => fireEvent.mouseDown(document.body),
    },
    {
      name: "a touch elsewhere",
      save: () => fireEvent.touchStart(document.body),
    },
  ])("saves a project name with $name", async ({ save }) => {
    renderApp()
    const input = await startProjectRename("Garden")
    fireEvent.mouseDown(input)
    expect(screen.getByRole("textbox")).toBe(input)
    fireEvent.input(input, { target: { value: "Allotment" } })
    save()
    expect(await screen.findByRole("link", { name: "Allotment" })).toBeTruthy()
    await waitFor(() => expect(savesSentToDatabase()).toHaveLength(1))
  })

  it("sends nothing when a rename is cancelled or changes nothing", async () => {
    renderApp()
    const draft = await startProjectRename("Garden")
    fireEvent.input(draft, { target: { value: "Discard this" } })
    fireEvent.keyDown(draft, { key: "Escape" })
    expect(screen.queryByRole("textbox")).toBeNull()

    const reopened = await startProjectRename("Garden")
    fireEvent.input(reopened, { target: { value: "Discard this too" } })
    fireEvent.click(screen.getByRole("button", { name: "Cancel rename" }))

    const blank = await startProjectRename("Garden")
    fireEvent.input(blank, { target: { value: "   " } })
    fireEvent.keyDown(blank, { key: "Enter" })

    const unchanged = await startProjectRename("Garden")
    fireEvent.keyDown(unchanged, { key: "Enter" })
    expect(await screen.findByRole("link", { name: "Garden" })).toBeTruthy()
    await finishPendingWork()
    expect(savesSentToDatabase()).toEqual([])
  })

  it("keeps the draft and the newer name when a project is renamed elsewhere", async () => {
    const list = (name: string) => (
      <ProjectList projects={[{ ...garden, name }]} isError={false} />
    )
    const { rerender } = renderApp(list("Garden"))
    const draft = await startProjectRename("Garden")
    fireEvent.input(draft, { target: { value: "Allot" } })
    rerender(list("Orchard"))
    expect(draft.value).toBe("Allot")
    fireEvent.keyDown(draft, { key: "Escape" })

    const untouched = await startProjectRename("Orchard")
    rerender(list("Meadow"))
    fireEvent.keyDown(untouched, { key: "Enter" })
    await finishPendingWork()
    expect(savesSentToDatabase()).toEqual([])
  })

  it("cancels a rename without closing the history dialog around it", async () => {
    renderApp()
    fireEvent.click(screen.getByRole("button", { name: "Search history" }))
    const history = within(
      await screen.findByRole("dialog", { name: "History" })
    )
    fireEvent.click(
      await history.findByRole("button", { name: "Actions for Garden" })
    )
    fireEvent.click(await screen.findByRole("menuitem", { name: "Rename" }))
    fireEvent.keyDown(history.getByRole("textbox", { name: "Project name" }), {
      key: "Escape",
    })
    await finishPendingWork()
    expect(history.queryByRole("textbox", { name: "Project name" })).toBeNull()
    expect(screen.getByRole("dialog", { name: "History" })).toBeTruthy()
  })

  it("keeps clicks and keys inside a project rename", async () => {
    const onClick = vi.fn()
    const onKeyDown = vi.fn()
    renderApp(
      <div onClick={onClick} onKeyDown={onKeyDown}>
        <ProjectList projects={[garden]} isError={false} />
      </div>
    )
    const input = await startProjectRename("Garden")
    onClick.mockClear()
    onKeyDown.mockClear()
    fireEvent.click(input)
    fireEvent.keyDown(input, { key: "Escape" })
    expect(onClick).not.toHaveBeenCalled()
    expect(onKeyDown).not.toHaveBeenCalled()
  })

  it.each([
    { place: "the deleted project", pathname: "/p/project-garden", home: true },
    { place: "a new chat in it", pathname: "/c/chat-garden", home: true },
    { place: "a chat outside it", pathname: "/c/chat-1", home: false },
    { place: "another project", pathname: "/p/project-taxes", home: false },
  ])("deletes a project while viewing $place", async ({ pathname, home }) => {
    app.pathname = pathname
    app.chats.history = [chat]
    app.chats.chats = [
      chat,
      { ...chat, id: "chat-garden", project_id: garden.id, hasMessages: false },
    ]
    const reply = Promise.withResolvers<Response>()
    requestApi.mockReturnValue(reply.promise)
    renderApp()
    await chooseProjectAction("Garden", "Delete")
    const dialog = within(await screen.findByRole("dialog"))
    expect(dialog.getByText(/Garden/)).toBeTruthy()
    expect(requestApi).not.toHaveBeenCalled()

    fireEvent.click(dialog.getByRole("button", { name: "Delete Project" }))
    const pending = await dialog.findByRole<HTMLButtonElement>("button", {
      name: "Deleting…",
    })
    fireEvent.click(pending)
    expect(requestApi).toHaveBeenCalledExactlyOnceWith(
      "/api/projects/project-garden",
      { method: "DELETE" }
    )
    expect(app.push).not.toHaveBeenCalled()

    savedProjects = [taxes]
    await act(async () => reply.resolve(new Response(null, { status: 204 })))
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull()
      expect(screen.queryByRole("link", { name: "Garden" })).toBeNull()
    })
    expect(app.push.mock.calls).toEqual(home ? [["/"]] : [])
  })

  it("keeps the project and its confirmation when deleting fails or is cancelled", async () => {
    app.pathname = "/p/project-garden"
    requestApi.mockResolvedValue(Response.json({}, { status: 500 }))
    renderApp()
    await chooseProjectAction("Garden", "Delete")
    const dialog = within(await screen.findByRole("dialog"))
    fireEvent.click(dialog.getByRole("button", { name: "Delete Project" }))
    await waitFor(() => expect(requestApi).toHaveBeenCalledOnce())
    const retry = await dialog.findByRole<HTMLButtonElement>("button", {
      name: "Delete Project",
    })
    await waitFor(() => expect(retry.disabled).toBe(false))
    expect(dialog.getByRole("alert").textContent).toBe(
      "Couldn't delete this project. Try again."
    )
    expect(app.push).not.toHaveBeenCalled()

    fireEvent.click(dialog.getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(requestApi).toHaveBeenCalledOnce()
    expect(screen.getByRole("link", { name: "Garden" })).toBeTruthy()
  })

  it("tells the history dialog when a project is opened or created", async () => {
    const onNavigate = vi.fn()
    renderApp(
      <ProjectList
        projects={[garden]}
        isError={false}
        onNavigate={onNavigate}
      />
    )
    const link = screen.getByRole("link", { name: "Garden" })
    fireEvent.click(link, { metaKey: true })
    expect(onNavigate).not.toHaveBeenCalled()
    fireEvent.click(link)
    expect(onNavigate).toHaveBeenCalledOnce()

    fireEvent.click(screen.getByRole("button", { name: "New project" }))
    const input = await screen.findByRole("textbox", { name: "Project name" })
    fireEvent.input(input, { target: { value: "Book club" } })
    expect(onNavigate).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole("button", { name: "Create Project" }))
    await waitFor(() => expect(onNavigate).toHaveBeenCalledTimes(2))
  })
})
