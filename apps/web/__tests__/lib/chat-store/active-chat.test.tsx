import {
  ActiveChatProvider,
  useActiveChat,
} from "@/lib/chat-store/active-chat/provider"
import { cleanup, renderHook } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

const address = vi.hoisted(() => ({ pathname: "/" }))
vi.mock("next/navigation", () => ({ usePathname: () => address.pathname }))

afterEach(cleanup)

it("follows the chat in the page address", () => {
  address.pathname = "/"
  const { result, rerender } = renderHook(useActiveChat, {
    wrapper: ActiveChatProvider,
  })
  expect(result.current.chatId).toBeNull()

  address.pathname = "/c/chat-1"
  rerender()
  expect(result.current.chatId).toBe("chat-1")

  address.pathname = "/p/project-1"
  rerender()
  expect(result.current.chatId).toBeNull()
})
