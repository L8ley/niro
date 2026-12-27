import "@/__tests__/ui-sdk-setup"
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { DialogContent, DialogTitle } from "@/components/ui/dialog"
import { DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { PopoverContent } from "@/components/ui/popover"
import { TooltipContent } from "@/components/ui/tooltip"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { AlertDialog, AlertDialogTrigger } from "@ui-sdk/react/alert-dialog"
import { Dialog, DialogTrigger } from "@ui-sdk/react/dialog"
import { Drawer, DrawerClose, DrawerTrigger } from "@ui-sdk/react/drawer"
import {
  Popover,
  PopoverClose,
  PopoverTitle,
  PopoverTrigger,
} from "@ui-sdk/react/popover"
import { Tooltip, TooltipTrigger } from "@ui-sdk/react/tooltip"
import { describe, expect, it, vi } from "vitest"

const agent = createAgent()

describe("UI SDK overlays", () => {
  it("opens a named dialog and returns focus to its trigger when closed", async () => {
    render(
      <Dialog>
        <DialogTrigger>Open settings</DialogTrigger>
        <DialogContent>
          <DialogTitle>Settings</DialogTitle>
        </DialogContent>
      </Dialog>
    )

    const trigger = screen.getByRole("button", { name: "Open settings" })
    fireEvent.click(trigger)
    expect(await screen.findByRole("dialog", { name: "Settings" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Close" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(document.activeElement).toBe(trigger)
  })

  it("keeps cancellation separate from the destructive confirmation action", async () => {
    const remove = vi.fn()
    render(
      <AlertDialog>
        <AlertDialogTrigger>Delete chat</AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogTitle>Delete this chat?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes the saved chat.
          </AlertDialogDescription>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction action={remove}>Delete forever</AlertDialogAction>
        </AlertDialogContent>
      </AlertDialog>
    )

    fireEvent.click(screen.getByRole("button", { name: "Delete chat" }))
    expect(
      await screen.findByRole("alertdialog", { name: "Delete this chat?" })
    ).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    expect(remove).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: "Delete chat" }))
    fireEvent.click(
      await screen.findByRole("button", { name: "Delete forever" })
    )
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    expect(remove).toHaveBeenCalledOnce()
  })

  it("opens and closes a mobile drawer through its named controls", async () => {
    render(
      <Drawer>
        <DrawerTrigger>Choose model</DrawerTrigger>
        <DrawerContent>
          <DrawerTitle>Models</DrawerTitle>
          <DrawerClose>Done</DrawerClose>
        </DrawerContent>
      </Drawer>
    )

    fireEvent.click(screen.getByRole("button", { name: "Choose model" }))
    expect(await screen.findByRole("dialog", { name: "Models" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Done" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("supports a dialog presented as a mobile sheet", async () => {
    render(
      <Dialog presentation="sheet">
        <DialogTrigger>Open mobile settings</DialogTrigger>
        <DialogContent>
          <DialogTitle>Mobile settings</DialogTitle>
        </DialogContent>
      </Dialog>
    )

    const trigger = screen.getByRole("button", { name: "Open mobile settings" })
    fireEvent.click(trigger)
    const sheet = await screen.findByRole("dialog", { name: "Mobile settings" })
    expect(sheet.getAttribute("data-presentation")).toBe("sheet")
    fireEvent.click(screen.getByRole("button", { name: "Close" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(document.activeElement).toBe(trigger)
  })

  it("dismisses only the nested popup on Escape and restores focus through both layers", async () => {
    render(
      <Dialog>
        <DialogTrigger>Open preferences</DialogTrigger>
        <DialogContent>
          <DialogTitle>Preferences</DialogTitle>
          <Popover>
            <PopoverTrigger>Choose tools</PopoverTrigger>
            <PopoverContent>
              <PopoverTitle>Available tools</PopoverTitle>
              <PopoverClose>Finish</PopoverClose>
            </PopoverContent>
          </Popover>
        </DialogContent>
      </Dialog>
    )

    const dialogTrigger = screen.getByRole("button", {
      name: "Open preferences",
    })
    fireEvent.click(dialogTrigger)
    const popoverTrigger = await screen.findByRole("button", {
      name: "Choose tools",
    })
    fireEvent.click(popoverTrigger)
    const closePopover = await screen.findByRole("button", { name: "Finish" })
    fireEvent.keyDown(closePopover, { key: "Escape" })

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Available tools" })
      ).toBeNull()
    )
    expect(screen.getByRole("dialog", { name: "Preferences" })).toBeTruthy()
    expect(document.activeElement).toBe(popoverTrigger)

    fireEvent.keyDown(popoverTrigger, { key: "Escape" })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(document.activeElement).toBe(dialogTrigger)
  })

  it("lets an agent find a popover and dismiss it through its close action", async () => {
    render(
      <Popover>
        <PopoverTrigger>Chat tools</PopoverTrigger>
        <PopoverContent>
          <PopoverTitle>Tool options</PopoverTitle>
          <PopoverClose>Finish choosing tools</PopoverClose>
        </PopoverContent>
      </Popover>
    )

    const components = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    expect(components.map((entry) => entry.label)).toContain("Chat tools")
    for (const entry of components) expect(entry.label).toBeTruthy()

    await act(async () => {
      const result = await agent.act({
        steps: [{ ref: "Chat tools", action: "setOpen", args: [true] }],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })
    expect(screen.getByRole("dialog", { name: "Tool options" })).toBeTruthy()

    await act(async () => {
      const result = await agent.act({
        steps: [
          {
            ref: "Tool options",
            action: "press",
            args: ["Finish choosing tools"],
          },
        ],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("names an icon trigger from its tooltip before the tooltip opens", () => {
    render(
      <Tooltip type="label">
        <TooltipTrigger>
          <span aria-hidden>+</span>
        </TooltipTrigger>
        <TooltipContent>New chat</TooltipContent>
      </Tooltip>
    )

    expect(screen.getByRole("button", { name: "New chat" })).toBeTruthy()
  })
})
