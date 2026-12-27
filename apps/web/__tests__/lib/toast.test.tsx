import "@/__tests__/ui-sdk-setup"
import { Toaster } from "@/components/ui/toast"
import { toast } from "@/lib/toast"
import { act, render, screen } from "@testing-library/react"
import { expect, it } from "vitest"

it("shows a notice's title and description", async () => {
  render(<Toaster />)

  act(() => {
    toast({
      title: "API key saved",
      description: "OpenRouter will check the key when you use it.",
      status: "success",
    })
  })

  expect(await screen.findByText("API key saved")).toBeTruthy()
  expect(
    screen.getByText("OpenRouter will check the key when you use it.")
  ).toBeTruthy()
})
