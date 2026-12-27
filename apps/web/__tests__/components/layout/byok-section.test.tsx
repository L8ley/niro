import "@/__tests__/ui-sdk-setup"
import { ByokSection } from "@/app/components/layout/settings/apikeys/byok-section"
import { Toaster } from "@/components/ui/toast"
import { TanstackQueryProvider } from "@/lib/tanstack-query/tanstack-query-provider"
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { toast } from "@ui-sdk/react/toast"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const catalog = vi.hoisted(() => ({
  userKeyStatus: { openrouter: false },
  refreshAll: vi.fn(),
}))
// The icon package imports JSON that Node can't load in tests.
vi.mock("@lobehub/icons", () => ({ OpenRouter: () => null }))
vi.mock("@/lib/providers", () => ({
  PROVIDERS: [{ id: "openrouter", name: "OpenRouter", icon: () => null }],
}))
vi.mock("@/lib/model-store/provider", () => ({
  useModelCatalog: () => catalog,
}))

const request = vi.fn<typeof fetch>()

beforeEach(() => {
  catalog.userKeyStatus.openrouter = false
  catalog.refreshAll.mockReset().mockResolvedValue(undefined)
  request.mockReset().mockResolvedValue(Response.json({ success: true }))
  vi.stubGlobal("fetch", request)
})
afterEach(() => {
  toast.dismiss()
  vi.unstubAllGlobals()
})

function renderSection() {
  render(
    <TanstackQueryProvider>
      <ByokSection />
      <Toaster />
    </TanstackQueryProvider>
  )
  return screen.getByLabelText<HTMLInputElement>("API Key")
}

function sentRequests() {
  return request.mock.calls.map(([url, init]) => ({
    url,
    method: init?.method,
    body: JSON.parse(String(init?.body)),
  }))
}

const saveButton = () => screen.getByRole("button", { name: "Save" })

async function confirmDelete() {
  fireEvent.click(screen.getByRole("button", { name: "Delete" }))
  const confirmation = await screen.findByRole("alertdialog", {
    name: "Delete API Key",
  })
  expect(request).not.toHaveBeenCalled()
  fireEvent.click(within(confirmation).getByRole("button", { name: "Delete" }))
}

it("saves a trimmed key, refreshes access and empties the field", async () => {
  const field = renderSection()
  expect(field.type).toBe("password")
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull()
  fireEvent.input(field, { target: { value: "   " } })
  expect(saveButton().hasAttribute("disabled")).toBe(true)

  fireEvent.input(field, { target: { value: "  sk-or-v1-test  " } })
  fireEvent.click(saveButton())

  expect(await screen.findByText("API key saved")).toBeTruthy()
  expect(sentRequests()).toEqual([
    {
      url: "/api/user-keys",
      method: "POST",
      body: { provider: "openrouter", apiKey: "sk-or-v1-test" },
    },
  ])
  await waitFor(() => expect(field.value).toBe(""))
  expect(catalog.refreshAll).toHaveBeenCalledOnce()
})

it("keeps the typed key when saving fails", async () => {
  request.mockResolvedValue(new Response(null, { status: 500 }))
  const field = renderSection()
  fireEvent.input(field, { target: { value: "sk-or-v1-test" } })
  fireEvent.click(saveButton())

  expect(await screen.findByText("Failed to save API key")).toBeTruthy()
  expect(field.value).toBe("sk-or-v1-test")
  expect(saveButton().hasAttribute("disabled")).toBe(false)
  expect(catalog.refreshAll).not.toHaveBeenCalled()
})

it("deletes a saved key only after confirmation", async () => {
  catalog.userKeyStatus.openrouter = true
  const field = renderSection()
  expect(field.placeholder).toBe("Replace saved key")
  await confirmDelete()

  expect(await screen.findByText("API key deleted")).toBeTruthy()
  expect(sentRequests()).toEqual([
    {
      url: "/api/user-keys",
      method: "DELETE",
      body: { provider: "openrouter" },
    },
  ])
  expect(catalog.refreshAll).toHaveBeenCalledOnce()
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
})

it("reports a failed delete without refreshing access", async () => {
  catalog.userKeyStatus.openrouter = true
  request.mockResolvedValue(new Response(null, { status: 500 }))
  renderSection()
  await confirmDelete()

  expect(await screen.findByText("Failed to delete API key")).toBeTruthy()
  expect(catalog.refreshAll).not.toHaveBeenCalled()
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
})

it("saves on Enter and keeps the button's name while saving", async () => {
  const answer = Promise.withResolvers<Response>()
  request.mockReturnValue(answer.promise)
  const field = renderSection()
  expect(field.autocomplete).toBe("off")
  fireEvent.input(field, { target: { value: "sk-or-v1-test" } })
  // jsdom doesn't submit on Enter. A browser does, through the submit button.
  expect(saveButton().getAttribute("type")).toBe("submit")
  field.form?.requestSubmit()

  await waitFor(() => expect(field.disabled).toBe(true))
  expect(saveButton().hasAttribute("disabled")).toBe(true)
  expect(saveButton().textContent).toBe("")

  await act(async () => answer.resolve(Response.json({ success: true })))
  await waitFor(() => expect(field.value).toBe(""))
  expect(request).toHaveBeenCalledOnce()
})

it("focuses Cancel first and sends nothing when the delete is cancelled", async () => {
  catalog.userKeyStatus.openrouter = true
  renderSection()
  fireEvent.click(screen.getByRole("button", { name: "Delete" }))
  const cancel = await screen.findByRole("button", { name: "Cancel" })
  await waitFor(() => expect(document.activeElement).toBe(cancel))
  fireEvent.click(cancel)
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
  expect(request).not.toHaveBeenCalled()
})
