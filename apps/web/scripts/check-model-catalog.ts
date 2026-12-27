import { readFile, rename, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parseArgs } from "node:util"
import {
  MODEL_CATALOG_TIMEOUT_MS,
  OPENROUTER_MODELS_URL,
} from "../lib/models/catalog"
import {
  checkModelCatalog,
  createCatalogBaseline,
} from "../lib/models/catalog-check"

const DEFAULT_BASELINE_PATH = fileURLToPath(
  new URL("../lib/models/catalog-baseline.json", import.meta.url)
)

export async function runCatalogCheck(
  args: string[] = process.argv.slice(2)
): Promise<number> {
  const { values } = parseArgs({
    args,
    options: {
      baseline: { type: "string", default: DEFAULT_BASELINE_PATH },
      report: { type: "string" },
      "update-baseline": { type: "boolean", default: false },
    },
    strict: true,
    allowPositionals: false,
  })
  if (values["update-baseline"] && values.report) {
    throw new Error("--update-baseline and --report cannot be used together")
  }
  if (values.report && resolve(values.report) === resolve(values.baseline)) {
    throw new Error("--report must not overwrite the reviewed baseline")
  }
  if (values.report) await rm(values.report, { force: true })

  const response = await fetch(OPENROUTER_MODELS_URL, {
    signal: AbortSignal.timeout(MODEL_CATALOG_TIMEOUT_MS),
  })
  if (!response.ok)
    throw new Error(`OpenRouter catalog request failed: ${response.status}`)
  const payload: unknown = await response.json()

  if (values["update-baseline"]) {
    await writeJson(values.baseline, createCatalogBaseline(payload))
    process.stdout.write(
      `Reviewed catalog baseline updated at ${values.baseline}\n`
    )
    return 0
  }

  const baseline: unknown = JSON.parse(await readFile(values.baseline, "utf8"))
  const report = checkModelCatalog(payload, baseline)
  if (values.report) await writeJson(values.report, report)
  process.stdout.write(`${report.markdown}\n`)
  return report.hasFindings ? 1 : 0
}

async function writeJson(destination: string, payload: unknown): Promise<void> {
  const temporaryPath = `${destination}.${process.pid}.tmp`
  try {
    await writeFile(temporaryPath, `${JSON.stringify(payload, null, 2)}\n`)
    await rename(temporaryPath, destination)
  } finally {
    await rm(temporaryPath, { force: true })
  }
}

const scriptPath = process.argv[1]
if (scriptPath && import.meta.url === pathToFileURL(scriptPath).href) {
  runCatalogCheck()
    .then((exitCode) => {
      process.exitCode = exitCode
    })
    .catch((error: unknown) => {
      process.stderr.write(
        `Catalog check failed: ${error instanceof Error ? error.message : String(error)}\n`
      )
      process.exitCode = 1
    })
}
