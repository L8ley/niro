import "@/__tests__/ui-sdk-setup"
import { ImageLightbox } from "@/app/components/chat/image-lightbox"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { expect, it } from "vitest"

it("opens the full image with one close button", async () => {
  render(
    <ImageLightbox src="/beach.png" alt="A beach at dusk">
      <button>View image</button>
    </ImageLightbox>
  )
  fireEvent.click(screen.getByRole("button", { name: "View image" }))

  expect(
    await screen.findByRole("dialog", { name: "A beach at dusk" })
  ).toBeTruthy()
  expect(
    screen.getByRole("img", { name: "A beach at dusk" }).getAttribute("src")
  ).toBe("/beach.png")
  fireEvent.click(screen.getByRole("button", { name: "Close" }))
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
})
