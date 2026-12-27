import { appendFile, readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { z } from "zod"
import { catalogCheckReportSchema } from "../lib/models/catalog-check"
import { publishCatalogReport } from "../lib/models/catalog-issue"

export async function runCatalogPublisher(
  args = process.argv.slice(2)
): Promise<void> {
  const { values } = parseArgs({
    args,
    options: { report: { type: "string" } },
    strict: true,
  })
  if (!values.report)
    throw new Error("A catalog report is required: --report <path>")

  const environment = z
    .object({
      GITHUB_REPOSITORY: z.string().min(1),
      GITHUB_TOKEN: z.string().min(1),
      GITHUB_STEP_SUMMARY: z.string().min(1).optional(),
    })
    .parse(process.env)
  const report = catalogCheckReportSchema.parse(
    JSON.parse(await readFile(values.report, "utf8"))
  )

  if (environment.GITHUB_STEP_SUMMARY) {
    await appendFile(environment.GITHUB_STEP_SUMMARY, `${report.markdown}\n`)
  }
  await publishCatalogReport(
    report,
    environment.GITHUB_REPOSITORY,
    environment.GITHUB_TOKEN
  )
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  runCatalogPublisher().catch((error: unknown) => {
    console.error(
      error instanceof Error
        ? error.message
        : "Failed to publish the catalog report"
    )
    process.exitCode = 1
  })
}
