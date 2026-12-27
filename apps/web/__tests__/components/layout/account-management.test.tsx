import "@/__tests__/ui-sdk-setup"
import { AccountManagement } from "@/app/components/layout/settings/account/account-management"
import { Toaster } from "@/components/ui/toast"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { toast } from "@ui-sdk/react/toast"
import { JSDOM } from "jsdom"
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest"

const account = vi.hoisted(() => ({
  signOut: vi.fn(),
  resetChats: vi.fn(),
  push: vi.fn(),
}))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: account.push }),
}))
vi.mock("@/lib/user-store/provider", () => ({
  useUser: () => ({ user: { id: "user-1" }, signOut: account.signOut }),
}))
vi.mock("@/lib/chat-store/chats/provider", () => ({
  useChats: () => ({ resetChats: account.resetChats }),
}))

const storageWindow = new JSDOM("", { url: "http://localhost" }).window
const draftKey = "niro:user-1:draft:home"

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal("localStorage", storageWindow.localStorage)
  localStorage.clear()
  localStorage.setItem(draftKey, "Unsent message")
  localStorage.setItem("theme", "dark")
  render(
    <>
      <AccountManagement />
      <Toaster />
    </>
  )
})
afterEach(() => {
  toast.dismiss()
  vi.unstubAllGlobals()
})
afterAll(() => storageWindow.close())

const signOutButton = () =>
  screen.getByRole<HTMLButtonElement>("button", { name: "Sign out" })

it("clears the person's drafts and chats and goes home once signed out", async () => {
  const signOut = Promise.withResolvers<void>()
  account.signOut.mockReturnValue(signOut.promise)

  fireEvent.click(screen.getByRole("button", { name: "Sign out" }))
  expect(account.signOut).toHaveBeenCalledOnce()
  expect(localStorage.getItem(draftKey)).toBe("Unsent message")
  expect(account.resetChats).not.toHaveBeenCalled()
  expect(account.push).not.toHaveBeenCalled()
  expect(signOutButton().disabled).toBe(true)

  await act(async () => signOut.resolve())
  expect(localStorage.getItem(draftKey)).toBeNull()
  expect(localStorage.getItem("theme")).toBe("dark")
  expect(account.resetChats).toHaveBeenCalledOnce()
  expect(account.push).toHaveBeenCalledExactlyOnceWith("/")
})

it("keeps drafts and chats and says so when signing out fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {})
  account.signOut.mockRejectedValue(new Error("Offline"))

  fireEvent.click(screen.getByRole("button", { name: "Sign out" }))

  await waitFor(() =>
    expect(screen.getByText("Failed to sign out")).toBeTruthy()
  )
  expect(localStorage.getItem(draftKey)).toBe("Unsent message")
  expect(account.resetChats).not.toHaveBeenCalled()
  expect(account.push).not.toHaveBeenCalled()
  await waitFor(() => expect(signOutButton().disabled).toBe(false))
})
