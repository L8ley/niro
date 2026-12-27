import { TanstackQueryProvider } from "@/lib/tanstack-query/tanstack-query-provider"
import { useQuery } from "@tanstack/react-query"
import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const MINUTE_MS = 60_000

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it("reuses an answer for a minute, then keeps showing it while checking again", async () => {
  const load = vi.fn(async () => `answer ${load.mock.calls.length}`)
  function Answer() {
    return (
      <p>{useQuery({ queryKey: ["answer"], queryFn: load }).data ?? "…"}</p>
    )
  }
  const page = (isOpen: boolean) => (
    <TanstackQueryProvider>{isOpen && <Answer />}</TanstackQueryProvider>
  )
  const { rerender } = render(page(true))
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(screen.getByText("answer 1")).toBeTruthy()

  rerender(page(false))
  await act(() => vi.advanceTimersByTimeAsync(MINUTE_MS / 2))
  rerender(page(true))
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(load).toHaveBeenCalledTimes(1)

  await act(() => vi.advanceTimersByTimeAsync(MINUTE_MS))
  await act(async () => {
    window.dispatchEvent(new Event("visibilitychange"))
    await vi.advanceTimersByTimeAsync(0)
  })
  expect(load).toHaveBeenCalledTimes(1)

  rerender(page(false))
  await act(() => vi.advanceTimersByTimeAsync(20 * MINUTE_MS))
  rerender(page(true))
  expect(screen.getByText("answer 1")).toBeTruthy()
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(screen.getByText("answer 2")).toBeTruthy()
})
