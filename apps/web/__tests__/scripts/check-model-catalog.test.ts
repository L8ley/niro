// @vitest-environment node

import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import { parseOpenRouterCatalog } from "@/lib/models/catalog"
import { runCatalogCheck } from "@/scripts/check-model-catalog"
import { MODEL_DEFAULT, NIRO_MODELS } from "@niro/shared/models/config"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

let evidenceDirectory: string
let baselinePath: string
let reportPath: string
let models: ReturnType<typeof parseOpenRouterCatalog>
const fetchMock = vi.fn<typeof fetch>()
const defaultId = MODEL_DEFAULT.slice("openrouter:".length)

function createModel(
  id: string
): ReturnType<typeof parseOpenRouterCatalog>[number] {
  return {
    id,
    name: id,
    context_length: 1050000,
    pricing: { prompt: "0.0000001", completion: "0.0000005" },
    architecture: { input_modalities: ["text"], output_modalities: ["text"] },
    supported_parameters: ["tools"],
    expiration_date: null,
    endpoints: ["/api/v1/chat/completions"],
  }
}

beforeEach(async () => {
  evidenceDirectory = await mkdtemp(join(tmpdir(), "niro-catalog-cli-"))
  baselinePath = join(evidenceDirectory, "reviewed.json")
  reportPath = join(evidenceDirectory, "report.json")
  models = NIRO_MODELS.map((policy) =>
    createModel(policy.id.slice("openrouter:".length))
  )
  await writeFile(
    baselinePath,
    JSON.stringify({
      modelIds: models.map((model) => model.id),
      prices: models.map(({ id, pricing }) => ({ id, pricing })),
    })
  )
  fetchMock.mockReset()
  fetchMock.mockImplementation(async () => Response.json({ data: models }))
  vi.stubGlobal("fetch", fetchMock)
})

afterEach(async () => {
  vi.unstubAllGlobals()
  await rm(evidenceDirectory, { recursive: true, force: true })
})

describe("catalog check command", () => {
  it("writes a healthy machine-readable report without changing the reviewed baseline", async () => {
    const originalBaseline = await readFile(baselinePath, "utf8")

    expect(
      await runCatalogCheck([
        "--baseline",
        baselinePath,
        "--report",
        reportPath,
      ])
    ).toBe(0)

    expect(JSON.parse(await readFile(reportPath, "utf8"))).toMatchObject({
      hasFindings: false,
    })
    expect(await readFile(baselinePath, "utf8")).toBe(originalBaseline)
  })

  it("returns a failing check and saves actionable findings for the publisher", async () => {
    models.push(createModel("openai/new-release"))

    expect(
      await runCatalogCheck([
        "--baseline",
        baselinePath,
        "--report",
        reportPath,
      ])
    ).toBe(1)

    expect(JSON.parse(await readFile(reportPath, "utf8"))).toMatchObject({
      hasFindings: true,
      markdown: expect.stringContaining("openai/new-release"),
    })
  })

  it.each(["http", "network", "schema"])(
    "does not leave a stale healthy report after a %s failure",
    async (failure) => {
      await writeFile(
        reportPath,
        JSON.stringify({ hasFindings: false, markdown: "Old healthy report" })
      )
      fetchMock.mockImplementation(async () => {
        if (failure === "network") throw new Error("Connection lost")
        if (failure === "http")
          return new Response("Unavailable", { status: 503 })
        return Response.json({
          data: [{ id: defaultId, pricing: "malformed" }],
        })
      })

      await expect(
        runCatalogCheck(["--baseline", baselinePath, "--report", reportPath])
      ).rejects.toThrow()

      await expect(readFile(reportPath)).rejects.toMatchObject({
        code: "ENOENT",
      })
    }
  )

  it("rejects report paths that resolve to the reviewed baseline", async () => {
    const originalBaseline = await readFile(baselinePath, "utf8")

    await expect(
      runCatalogCheck([
        "--baseline",
        baselinePath,
        "--report",
        relative(process.cwd(), baselinePath),
      ])
    ).rejects.toThrow()

    expect(await readFile(baselinePath, "utf8")).toBe(originalBaseline)
  })

  it("rejects a missing or invalid baseline instead of accepting all current changes", async () => {
    await writeFile(baselinePath, "invalid JSON")

    await expect(
      runCatalogCheck(["--baseline", baselinePath, "--report", reportPath])
    ).rejects.toThrow()
    await expect(readFile(reportPath)).rejects.toMatchObject({ code: "ENOENT" })

    await rm(baselinePath)
    await expect(
      runCatalogCheck(["--baseline", baselinePath, "--report", reportPath])
    ).rejects.toThrow()
    await expect(readFile(reportPath)).rejects.toMatchObject({ code: "ENOENT" })
  })

  it("accepts a reviewed snapshot only through the explicit update command", async () => {
    models.push(createModel("openai/new-release"))

    expect(
      await runCatalogCheck(["--baseline", baselinePath, "--update-baseline"])
    ).toBe(0)

    expect(JSON.parse(await readFile(baselinePath, "utf8"))).toMatchObject({
      modelIds: expect.arrayContaining(["openai/new-release", defaultId]),
    })
    expect(await readdir(evidenceDirectory)).toEqual(["reviewed.json"])
    expect(
      await runCatalogCheck([
        "--baseline",
        baselinePath,
        "--report",
        reportPath,
      ])
    ).toBe(0)
  })

  it("preserves the reviewed baseline when an enabled model is unavailable", async () => {
    const originalBaseline = await readFile(baselinePath, "utf8")
    models = models.filter((model) => model.id !== defaultId)

    await expect(
      runCatalogCheck(["--baseline", baselinePath, "--update-baseline"])
    ).rejects.toThrow()

    expect(await readFile(baselinePath, "utf8")).toBe(originalBaseline)
    expect(await readdir(evidenceDirectory)).toEqual(["reviewed.json"])
  })

  it("rejects unknown or conflicting arguments without writing files", async () => {
    const originalBaseline = await readFile(baselinePath, "utf8")

    await expect(runCatalogCheck(["--unknown"])).rejects.toThrow()
    await expect(
      runCatalogCheck([
        "--baseline",
        baselinePath,
        "--update-baseline",
        "--report",
        reportPath,
      ])
    ).rejects.toThrow()

    expect(await readFile(baselinePath, "utf8")).toBe(originalBaseline)
    expect(await readdir(evidenceDirectory)).toEqual(["reviewed.json"])
  })
})
