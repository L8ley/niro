import { GridReveal } from "@/components/ui/grid-reveal"
import { render } from "@testing-library/react"
import { domAnimation, LazyMotion } from "motion/react"
import { afterEach, describe, expect, it, vi } from "vitest"

afterEach(() => vi.restoreAllMocks())

describe("GridReveal", () => {
  it("renders within the app's strict LazyMotion provider", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null)

    const view = render(
      <LazyMotion features={domAnimation} strict>
        <GridReveal
          caption="Generating image…"
          role="status"
          aria-label="Generating image"
        />
      </LazyMotion>
    )

    expect(view.getByRole("status", { name: "Generating image" })).toBeTruthy()
  })
})
