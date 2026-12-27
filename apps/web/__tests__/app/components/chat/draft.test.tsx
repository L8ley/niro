import { clearUserDrafts, useChatDraft } from "@/lib/hooks/use-chat-draft"
import { act, renderHook } from "@testing-library/react"
import { JSDOM } from "jsdom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const storage = new JSDOM("", { url: "http://localhost" }).window
beforeEach(() => {
  vi.stubGlobal("localStorage", storage.localStorage)
  vi.stubGlobal("sessionStorage", storage.sessionStorage)
  localStorage.clear()
  sessionStorage.clear()
})
afterEach(() => vi.unstubAllGlobals())

it("keeps home, project, chat and account drafts separate across navigation", () => {
  const { result, rerender } = renderHook(
    ([account, project, chat]) => useChatDraft(chat ?? null, account, project),
    { initialProps: ["alice"] }
  )
  act(() => result.current.setDraftValue("home"))
  rerender(["alice", "garden"])
  expect(result.current.draftValue).toBe("")
  act(() => result.current.setDraftValue("garden"))
  rerender(["alice", "garden", "chat"])
  expect(result.current.draftValue).toBe("")
  rerender(["bob"])
  expect(result.current.draftValue).toBe("")
  rerender(["alice"])
  expect(result.current.draftValue).toBe("home")
  clearUserDrafts("alice")
  rerender([])
  expect(result.current.draftValue).toBe("")
  rerender(["alice", "garden"])
  expect(result.current.draftValue).toBe("")
})

it("transfers the guest draft only on the return from sign-in", () => {
  const { result, rerender } = renderHook(
    ({ userId }: { userId?: string }) => useChatDraft(null, userId),
    { initialProps: { userId: undefined } as { userId?: string } }
  )
  act(() => result.current.setDraftValue("Ready to send"))
  rerender({ userId: "bob" })
  expect(result.current.draftValue).toBe("")
  window.history.replaceState(null, "", "/?signedIn=1")
  rerender({ userId: "alice" })
  expect(result.current.draftValue).toBe("Ready to send")
  rerender({})
  expect(result.current.draftValue).toBe("")
})
