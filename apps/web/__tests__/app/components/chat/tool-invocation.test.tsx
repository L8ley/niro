import "@/__tests__/ui-sdk-setup"
import { ToolInvocation } from "@/app/components/chat/tool-invocation"
import { render, screen } from "@testing-library/react"
import type { UIMessage } from "ai"
import { expect, it } from "vitest"

function renderTool(
  name: string,
  state: "input-available" | "output-available",
  input: Record<string, unknown> = {}
) {
  const part = {
    type: `tool-${name}`,
    toolCallId: "call-1",
    state,
    input,
    ...(state === "output-available" && { output: "result" }),
  } as UIMessage["parts"][number]
  render(<ToolInvocation toolInvocations={[part]} />)
}

it.each([
  ["webSearch", "Searching the web", "Searched the web"],
  [
    "COMPOSIO_SEARCH_TOOLS",
    "Searching your connected apps",
    "Searched your connected apps",
  ],
  ["GMAIL_FETCH_EMAILS", "Searching your email", "Searched your email"],
  ["SLACK_FIND_USERS", "Finding Slack people", "Found Slack people"],
])("describes %s while running and when done", (name, running, done) => {
  renderTool(name, "input-available")
  expect(screen.getByText(running)).toBeTruthy()

  renderTool(name, "output-available")
  expect(screen.getByText(done)).toBeTruthy()
})

it("uses the connector's general label for a tool without its own", () => {
  renderTool("GOOGLECALENDAR_SOMETHING_NEW", "output-available")

  expect(screen.getByText("Checked your calendar")).toBeTruthy()
})

it.each(["unknownTool", "constructor", "webSearchLater"])(
  "shows the raw name for %s",
  (name) => {
    renderTool(name, "output-available")

    expect(screen.getByText(name)).toBeTruthy()
  }
)

it("distinguishes deep research from a regular search", () => {
  renderTool("webSearch", "input-available", { mode: "deep" })
  expect(screen.getByText("Running a deep search")).toBeTruthy()
})

it("shows what a tool searched for", () => {
  renderTool("NOTION_SEARCH_NOTION_PAGE", "input-available", {
    query: " roadmap ",
  })

  expect(screen.getByText("“roadmap”")).toBeTruthy()
})
