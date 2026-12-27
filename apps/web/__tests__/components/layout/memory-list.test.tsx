import "@/__tests__/ui-sdk-setup"
import { DialogManageMemories } from "@/app/components/layout/settings/preferences/dialog-manage-memories"
import { Toaster } from "@/components/ui/toast"
import { TanstackQueryProvider } from "@/lib/tanstack-query/tanstack-query-provider"
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { toast } from "@ui-sdk/react/toast"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const now = new Date(2026, 10, 18, 12)
const memories = [
  { memory: "Prefers tea", createdAt: new Date(2026, 10, 18, 9) },
  { memory: "Lives in Chicago", createdAt: new Date(2026, 10, 17, 11) },
  { memory: "Has a cat", createdAt: new Date(2026, 10, 15, 11) },
  { memory: "Plays chess", createdAt: new Date(2026, 10, 3, 11) },
  { memory: "Learning Dutch", createdAt: new Date(2026, 8, 4, 11) },
].map(({ memory, createdAt }, index) => ({
  id: `00000000-0000-4000-8000-00000000000${index}`,
  memory,
  createdAt: createdAt.toISOString(),
}))

const answerDelete = vi.fn<() => Promise<Response>>()
let savedMemories: typeof memories

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(now)
  savedMemories = memories
  answerDelete.mockReset()
  vi.stubGlobal("fetch", (_url: string, init?: RequestInit) =>
    init?.method === "DELETE"
      ? answerDelete()
      : Promise.resolve(Response.json(savedMemories))
  )
})
afterEach(() => {
  toast.dismiss()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function openMemories() {
  render(
    <TanstackQueryProvider>
      <DialogManageMemories isOpen setIsOpen={() => {}} />
      <Toaster />
    </TanstackQueryProvider>
  )
}

async function confirmDeleteAll() {
  fireEvent.click(await screen.findByRole("button", { name: "Delete all" }))
  const confirmation = await screen.findByRole("alertdialog", {
    name: "Delete all memories?",
  })
  fireEvent.click(
    within(confirmation).getByRole("button", { name: "Delete all" })
  )
}

it("says how long ago each memory was saved", async () => {
  openMemories()
  await screen.findByText("Prefers tea")
  for (const age of ["Today", "Yesterday", "3d ago", "2w ago", "Sep 4"]) {
    expect(screen.getByText(age)).toBeTruthy()
  }
  expect(screen.getByText("5 memories")).toBeTruthy()
})

it("reads a date slightly ahead of this device's clock as today", async () => {
  const createdAt = new Date(now.getTime() + 60_000).toISOString()
  savedMemories = [{ ...memories[0], createdAt }]
  openMemories()
  expect(await screen.findByText("Today")).toBeTruthy()
})

it("explains an empty list without offering to delete it", async () => {
  savedMemories = []
  openMemories()
  expect(await screen.findByText("No memories yet")).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Delete all" })).toBeNull()
})

it("empties the list at once and confirms when every memory is deleted", async () => {
  const deletion = Promise.withResolvers<Response>()
  answerDelete.mockReturnValue(deletion.promise)
  openMemories()
  await confirmDeleteAll()
  await waitFor(() => expect(screen.queryByText("Prefers tea")).toBeNull())

  savedMemories = []
  deletion.resolve(Response.json({ success: true }))
  expect(await screen.findByText("All memories deleted")).toBeTruthy()
  expect(await screen.findByText("No memories yet")).toBeTruthy()
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
})

it("brings the memories back when deleting them fails", async () => {
  answerDelete.mockResolvedValue(new Response(null, { status: 500 }))
  openMemories()
  await confirmDeleteAll()
  expect(await screen.findByText("Failed to delete memories")).toBeTruthy()
  expect(await screen.findByText("Prefers tea")).toBeTruthy()
  expect(screen.getByText("5 memories")).toBeTruthy()
})
