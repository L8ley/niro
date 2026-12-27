import "@/__tests__/ui-sdk-setup"
import { FeedbackWidget } from "@/app/components/chat/feedback-widget"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { domAnimation, LazyMotion } from "motion/react"
import { afterEach, describe, expect, it } from "vitest"

const agent = createAgent()
const viewportWidth = window.innerWidth

afterEach(() =>
  Object.defineProperty(window, "innerWidth", {
    value: viewportWidth,
    configurable: true,
  })
)

describe("FeedbackWidget", () => {
  it("opens feedback, accepts agent input, and restores focus after closing", async () => {
    render(
      <LazyMotion features={domAnimation} strict>
        <FeedbackWidget authUserId="test-user" />
      </LazyMotion>
    )

    const trigger = screen.getByRole("button", { name: "Help" })
    fireEvent.click(trigger)
    expect(await screen.findByRole("dialog", { name: "Feedback" })).toBeTruthy()

    const components = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    for (const entry of components)
      expect(entry.label, `${entry.component} has no name`).toBeTruthy()
    expect(components.map((entry) => entry.label)).toContain("Feedback message")

    await act(async () => {
      const result = await agent.act({
        steps: [
          {
            ref: "Feedback message",
            action: "setValue",
            args: ["Make the model picker easier to search."],
          },
        ],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })
    expect(
      screen.getByRole<HTMLTextAreaElement>("textbox", {
        name: "Feedback message",
      }).value
    ).toBe("Make the model picker easier to search.")
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Submit feedback" })
        .disabled
    ).toBe(false)

    fireEvent.click(screen.getByRole("button", { name: "Close" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(document.activeElement).toBe(trigger)
  })

  it("hides the widget for anonymous users and narrow screens", () => {
    const view = render(<FeedbackWidget />)
    expect(screen.queryByRole("button", { name: "Help" })).toBeNull()

    view.unmount()
    Object.defineProperty(window, "innerWidth", {
      value: 600,
      configurable: true,
    })
    render(<FeedbackWidget authUserId="test-user" />)
    expect(screen.queryByRole("button", { name: "Help" })).toBeNull()
  })
})
