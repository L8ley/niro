// @vitest-environment node
import { GET } from "@/app/api/health/route"
import { expect, it } from "vitest"

it("reports a healthy server", async () => {
  const response = await GET()
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({ status: "ok" })
})
