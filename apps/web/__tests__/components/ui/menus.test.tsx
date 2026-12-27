import "@/__tests__/ui-sdk-setup"
import {
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { Menu, MenuTrigger } from "@ui-sdk/react/menu"
import { describe, expect, it, vi } from "vitest"

const agent = createAgent()

describe("menus", () => {
  it("runs a named menu action and closes the popup", async () => {
    const rename = vi.fn()
    render(
      <Menu>
        <MenuTrigger>Chat actions</MenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem value="rename" onSelect={rename}>
            Rename chat
          </DropdownMenuItem>
          <DropdownMenuItem value="delete" disabled>
            Delete chat
          </DropdownMenuItem>
        </DropdownMenuContent>
      </Menu>
    )
    fireEvent.click(screen.getByRole("button", { name: "Chat actions" }))
    const item = await screen.findByRole("menuitem", { name: "Rename chat" })
    expect(
      screen
        .getByRole("menuitem", { name: "Delete chat" })
        .getAttribute("aria-disabled")
    ).toBe("true")
    fireEvent.click(item)
    expect(rename).toHaveBeenCalledOnce()
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
  })

  it("lets an agent find and run a named menu action", async () => {
    const rename = vi.fn()
    render(
      <Menu>
        <MenuTrigger>Project actions</MenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem value="rename" onSelect={rename}>
            Rename project
          </DropdownMenuItem>
        </DropdownMenuContent>
      </Menu>
    )
    await act(async () => {
      const result = await agent.act({
        steps: [{ ref: "Project actions", action: "setOpen", args: [true] }],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })
    await act(async () => {
      const result = await agent.act({
        steps: [
          { ref: "Project actions", action: "press", args: ["Rename project"] },
        ],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })
    expect(rename).toHaveBeenCalledOnce()
    for (const entry of agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")) {
      expect(entry.label).toBeTruthy()
    }
  })
})
