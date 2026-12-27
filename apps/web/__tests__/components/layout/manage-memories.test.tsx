import "@/__tests__/ui-sdk-setup"
import { DialogManageMemories } from "@/app/components/layout/settings/preferences/dialog-manage-memories"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const memories = ["Prefers tea", "Lives in Chicago"].map((memory, index) => ({
  id: `00000000-0000-4000-8000-00000000000${index}`,
  memory,
  createdAt: new Date().toISOString(),
}))
const deleteRequests: unknown[] = []

beforeEach(() => {
  deleteRequests.length = 0
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    if (init?.method !== "DELETE") return Response.json(memories)
    deleteRequests.push(JSON.parse(String(init.body)))
    return Response.json({ success: true })
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DialogManageMemories isOpen setIsOpen={() => {}} />
    </QueryClientProvider>
  )
})
afterEach(() => vi.unstubAllGlobals())

it("shows when each memory was saved", async () => {
  expect(await screen.findAllByText("Today")).toHaveLength(memories.length)
})

it("deletes only the chosen memory", async () => {
  await screen.findByText("Prefers tea")

  fireEvent.click(screen.getAllByRole("button", { name: "" })[0])

  await waitFor(() =>
    expect(deleteRequests).toEqual([{ memoryId: memories[0].id }])
  )
})

it("asks for every memory to be deleted only after confirmation", async () => {
  fireEvent.click(await screen.findByRole("button", { name: "Delete all" }))
  const confirmation = await screen.findByRole("alertdialog")
  expect(deleteRequests).toEqual([])

  fireEvent.click(
    within(confirmation).getByRole("button", { name: "Delete all" })
  )

  await waitFor(() => expect(deleteRequests).toEqual([{ all: true }]))
})
