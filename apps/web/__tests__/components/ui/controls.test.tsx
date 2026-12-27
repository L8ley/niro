import "@/__tests__/ui-sdk-setup"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { Toaster } from "@/components/ui/toast"
import { toast } from "@/lib/toast"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { Tabs } from "@ui-sdk/react/tabs"
import { toast as sdkToast } from "@ui-sdk/react/toast"
import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

const agent = createAgent()

afterEach(() => sdkToast.dismiss())

function Preferences() {
  const [name, setName] = useState("")
  const [instructions, setInstructions] = useState("")
  const [hasMemory, setHasMemory] = useState(false)
  const [tab, setTab] = useState<string | null>("general")
  const [savedName, setSavedName] = useState("")

  return (
    <>
      <Label htmlFor="name">Display name</Label>
      <Input id="name" value={name} onValueChange={setName} required />
      <Label htmlFor="instructions">Instructions</Label>
      <Textarea
        id="instructions"
        value={instructions}
        onValueChange={setInstructions}
      />
      <Label htmlFor="memory">Memory</Label>
      <Switch id="memory" checked={hasMemory} onCheckedChange={setHasMemory} />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="Preferences">
          <TabsTab value="general">General</TabsTab>
          <TabsTab value="appearance">Appearance</TabsTab>
        </TabsList>
        <TabsPanel value="general">General preferences</TabsPanel>
        <TabsPanel value="appearance">Appearance preferences</TabsPanel>
      </Tabs>
      <Button onClick={() => setSavedName(name)}>Save profile</Button>
      <output aria-label="Saved name">{savedName}</output>
    </>
  )
}

describe("UI SDK controls", () => {
  it("keeps text fields controlled and preserves required validation", () => {
    render(<Preferences />)
    const name = screen.getByLabelText<HTMLInputElement>("Display name")
    const instructions =
      screen.getByLabelText<HTMLTextAreaElement>("Instructions")

    expect(name.checkValidity()).toBe(false)
    fireEvent.input(name, { target: { value: "Ada" } })
    fireEvent.input(instructions, { target: { value: "Use concise answers" } })
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }))

    expect(name.checkValidity()).toBe(true)
    expect(instructions.value).toBe("Use concise answers")
    expect(screen.getByLabelText("Saved name").textContent).toBe("Ada")
  })

  it("updates a setting and prevents changes while disabled", () => {
    const onCheckedChange = vi.fn()
    const view = render(
      <Switch aria-label="Memory" onCheckedChange={onCheckedChange} />
    )
    const control = screen.getByRole("switch", { name: "Memory" })
    fireEvent.click(control)

    expect(control.getAttribute("aria-checked")).toBe("true")
    expect(onCheckedChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: "press" })
    )

    view.rerender(
      <Switch aria-label="Memory" disabled onCheckedChange={onCheckedChange} />
    )
    fireEvent.click(control)
    expect(onCheckedChange).toHaveBeenCalledTimes(1)
  })

  it("changes the visible settings panel with arrow keys", async () => {
    render(<Preferences />)
    const general = screen.getByRole("tab", { name: "General" })
    general.focus()
    fireEvent.keyDown(general, { key: "ArrowRight" })
    await waitFor(() =>
      expect(
        screen
          .getByRole("tab", { name: "Appearance" })
          .getAttribute("aria-selected")
      ).toBe("true")
    )
    expect(screen.getByRole("tabpanel").textContent).toBe(
      "Appearance preferences"
    )
    expect(document.activeElement).toBe(
      screen.getByRole("tab", { name: "Appearance" })
    )
  })

  it("keeps the avatar fallback when the image fails", async () => {
    render(
      <Avatar role="img" aria-label="Ada's avatar">
        <AvatarImage src="/missing-avatar.png" alt="" />
        <AvatarFallback>AL</AvatarFallback>
      </Avatar>
    )
    const avatar = screen.getByRole("img", { name: "Ada's avatar" })
    const image = avatar.querySelector("img")
    if (!image) throw new Error("The avatar did not render its image")
    fireEvent.error(image)
    await waitFor(() => expect(screen.getByText("AL").hidden).toBe(false))
  })

  it("lets an agent find and change the styled controls through their public actions", async () => {
    render(<Preferences />)
    const components = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    for (const component of components) expect(component.label).toBeTruthy()
    expect(components.map((component) => component.label)).toEqual(
      expect.arrayContaining([
        "Display name",
        "Instructions",
        "Memory",
        "Preferences",
        "Save profile",
      ])
    )

    const preferences = components.find(
      (component) => component.label === "Preferences"
    )
    const appearance = preferences?.items?.find(
      (item) => item.label === "Appearance"
    )
    if (!appearance)
      throw new Error("Appearance was missing from the agent's choices")

    await act(async () => {
      const result = await agent.act({
        steps: [
          { ref: "Display name", action: "setValue", args: ["Ada"] },
          {
            ref: "Instructions",
            action: "setValue",
            args: ["Use concise answers"],
          },
          { ref: "Memory", action: "setChecked", args: [true] },
          { ref: "Preferences", action: "setValue", args: [appearance.value] },
        ],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })

    await act(async () => {
      const result = await agent.act({
        steps: [{ ref: "Save profile", action: "press" }],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })

    expect(screen.getByLabelText<HTMLInputElement>("Display name").value).toBe(
      "Ada"
    )
    expect(
      screen.getByLabelText<HTMLTextAreaElement>("Instructions").value
    ).toBe("Use concise answers")
    expect(
      screen
        .getByRole("switch", { name: "Memory" })
        .getAttribute("aria-checked")
    ).toBe("true")
    expect(screen.getByRole("tabpanel").textContent).toBe(
      "Appearance preferences"
    )
    expect(screen.getByLabelText("Saved name").textContent).toBe("Ada")
  })

  it("shows notifications and runs their action before dismissing", async () => {
    const undo = vi.fn()
    render(<Toaster />)
    act(() => {
      toast({
        title: "Saved",
        description: "Preferences updated",
        status: "success",
        button: { label: "Undo", onClick: undo },
      })
    })
    expect(await screen.findByText("Saved")).toBeTruthy()
    expect(screen.getByText("Preferences updated")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Undo" }))
    expect(undo).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByText("Saved")).toBeNull())
  })
})
