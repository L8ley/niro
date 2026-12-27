import { usePendingTurn } from "@/app/components/chat/use-pending-turn"
import { act, cleanup, renderHook } from "@testing-library/react"
import type { UIMessage } from "ai"
import { JSDOM } from "jsdom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const turn = { id: "message-1", text: "hello", attachments: [] }

beforeEach(() => {
  vi.stubGlobal(
    "localStorage",
    new JSDOM("", { url: "http://localhost" }).window.localStorage
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function open(storageKey = "chat-1", initialMessages: UIMessage[] = []) {
  return renderHook((key: string) => usePendingTurn(key, initialMessages), {
    initialProps: storageKey,
  })
}

it("offers an interrupted message again after a reload", () => {
  const first = open()
  act(() => first.result.current.begin(turn))
  first.unmount()

  expect(open().result.current.failure).toEqual({
    turn,
    message: "This message was interrupted.",
  })
})

it("drops the pending message once the server has it", () => {
  const first = open()
  act(() => first.result.current.begin(turn))
  first.unmount()

  const { result } = open("chat-1", [{ id: turn.id, role: "user", parts: [] }])

  expect(result.current.failure).toBeNull()
  expect(localStorage).toHaveLength(0)
})

it("keeps the failure reason with the pending message", () => {
  const { result } = open()
  act(() => result.current.begin(turn))

  let unhandled: string | null = ""
  act(() => {
    unhandled = result.current.fail(new Error("Connection lost"))
  })

  expect(unhandled).toBeNull()
  expect(result.current.failure).toEqual({ turn, message: "Connection lost" })
})

it("hands back the message when nothing is waiting to be retried", () => {
  const { result } = open()

  expect(result.current.fail(new Error("Connection lost"))).toBe(
    "Connection lost"
  )
  expect(result.current.failure).toBeNull()
})

it("keeps pending messages separate for each chat", () => {
  const { result, rerender } = open("chat-1")
  act(() => result.current.begin(turn))
  act(() => void result.current.fail(new Error("Connection lost")))

  rerender("chat-2")
  expect(result.current.failure).toBeNull()

  rerender("chat-1")
  expect(result.current.failure?.turn).toEqual(turn)
})

it("ignores unreadable saved data", () => {
  localStorage.setItem("chat-1", "{")

  expect(open().result.current.failure).toBeNull()
  expect(localStorage).toHaveLength(0)
})

it("forgets the message once it is cleared", () => {
  const { result } = open()
  act(() => result.current.begin(turn))
  act(() => result.current.clear())

  expect(localStorage).toHaveLength(0)
  expect(result.current.failure).toBeNull()
})
