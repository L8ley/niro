import {
  MODEL_DEFAULT,
  NIRO_MODELS,
  TITLE_MODEL,
} from "@niro/shared/models/config"
import { z } from "zod"
import {
  openRouterModelSchema,
  parseOpenRouterCatalog,
  pricePerMillion,
} from "./catalog"

const EXPIRATION_NOTICE_DAYS = 30
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000
const CHAT_COMPLETIONS_ENDPOINT = "/api/v1/chat/completions"
const VARIABLE_TOKEN_PRICE = "-1"

const baselineSchema = z
  .object({
    modelIds: z.array(openRouterModelSchema.shape.id).min(1),
    prices: z
      .array(openRouterModelSchema.pick({ id: true, pricing: true }))
      .min(1),
  })
  .refine(({ modelIds }) => new Set(modelIds).size === modelIds.length, {
    message: "The catalog baseline contains duplicate model IDs",
  })
  .refine(
    ({ prices }) =>
      new Set(prices.map((model) => model.id)).size === prices.length,
    {
      message: "The catalog baseline contains duplicate price entries",
    }
  )

export const catalogCheckReportSchema = z.object({
  hasFindings: z.boolean(),
  markdown: z.string().min(1),
})

type CatalogBaseline = z.infer<typeof baselineSchema>
export type CatalogCheckReport = z.infer<typeof catalogCheckReportSchema>
type OpenRouterModel = ReturnType<typeof parseOpenRouterCatalog>[number]

const catalogEnvelopeSchema = z.object({
  data: z.array(z.looseObject({ id: openRouterModelSchema.shape.id })).min(1),
})
const rawPricingSchema = z.object({
  prompt: z.string(),
  completion: z.string(),
})
const priceFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 8,
})

export function parseCatalogBaseline(payload: unknown): CatalogBaseline {
  return baselineSchema.parse(payload)
}

export function createCatalogBaseline(
  payload: unknown,
  now = new Date()
): CatalogBaseline {
  const models = parseRelevantCatalog(payload)
  const today = now.toISOString().slice(0, 10)
  const currentModels = new Map(models.map((model) => [model.id, model]))
  const prices = NIRO_MODELS.map((policy) => {
    const id = policy.id.slice("openrouter:".length)
    const model = currentModels.get(id)
    if (
      !model ||
      !isTextChatModel(model) ||
      (model.expiration_date && model.expiration_date <= today)
    ) {
      throw new Error(
        `Cannot review baseline while ${policy.id} is unavailable`
      )
    }
    return { id, pricing: model.pricing }
  }).sort((a, b) => a.id.localeCompare(b.id))

  return {
    modelIds: models
      .filter((model) => isDiscoveryCandidate(model, today))
      .map((model) => model.id)
      .sort(),
    prices,
  }
}

export function checkModelCatalog(
  payload: unknown,
  baselinePayload: unknown,
  now = new Date()
): CatalogCheckReport {
  const baseline = parseCatalogBaseline(baselinePayload)
  const models = parseRelevantCatalog(payload)
  const today = now.toISOString().slice(0, 10)
  const noticeDeadline =
    Date.parse(`${today}T00:00:00Z`) +
    EXPIRATION_NOTICE_DAYS * MILLISECONDS_PER_DAY
  const currentModels = new Map(models.map((model) => [model.id, model]))
  const reviewedPrices = new Map(
    baseline.prices.map((model) => [model.id, model.pricing])
  )
  const knownIds = new Set(baseline.modelIds)
  const newModels = models
    .filter(
      (model) => isDiscoveryCandidate(model, today) && !knownIds.has(model.id)
    )
    .map((model) => `- ${formatModel(model.id)}`)
    .sort()
  const unavailable: string[] = []
  const expiring: string[] = []
  const priceIncreases: string[] = []
  const unreviewed: string[] = []

  for (const policy of NIRO_MODELS) {
    const id = policy.id.slice("openrouter:".length)
    const model = currentModels.get(id)
    const label = formatModel(id)
    if (!model) {
      unavailable.push(`- ${label} is missing from OpenRouter's catalog.`)
      continue
    }
    if (!isTextChatModel(model))
      unavailable.push(`- ${label} no longer supports text chat completions.`)
    if (model.expiration_date) {
      if (model.expiration_date <= today)
        unavailable.push(`- ${label} expired on ${model.expiration_date}.`)
      else if (
        Date.parse(`${model.expiration_date}T00:00:00Z`) <= noticeDeadline
      ) {
        expiring.push(`- ${label} expires on ${model.expiration_date}.`)
      }
    }
    const previousPrices = reviewedPrices.get(id)
    if (!previousPrices) {
      unreviewed.push(`- ${label} needs a reviewed price baseline.`)
      continue
    }
    for (const rate of ["prompt", "completion"] as const) {
      const current = model.pricing[rate]
      const previous = previousPrices[rate]
      if (Number(current) > Number(previous)) {
        const unit = rate === "prompt" ? "input" : "output"
        priceIncreases.push(
          `- ${label}: ${unit} price increased from ${priceFormatter.format(pricePerMillion(previous))} to ${priceFormatter.format(pricePerMillion(current))} per 1M tokens.`
        )
      }
    }
  }

  const sections = [
    { title: "New models to review", lines: newModels },
    { title: "Unavailable enabled models", lines: unavailable.sort() },
    { title: "Expiring enabled models", lines: expiring.sort() },
    { title: "Price increases", lines: priceIncreases.sort() },
    { title: "Missing reviewed prices", lines: unreviewed.sort() },
  ].filter((section) => section.lines.length > 0)

  return {
    hasFindings: sections.length > 0,
    markdown: [
      "# OpenRouter catalog check",
      ...sections.map(
        (section) => `## ${section.title}\n\n${section.lines.join("\n")}`
      ),
      sections.length > 0
        ? "Review these findings before changing Niro's enabled models or free-tier access. After review, run `bun run catalog:baseline` to accept the current discovery and price snapshot."
        : "No catalog changes require review.",
    ].join("\n\n"),
  }
}

function parseRelevantCatalog(payload: unknown): OpenRouterModel[] {
  const { data } = catalogEnvelopeSchema.parse(payload)
  const enabledIds = new Set(
    NIRO_MODELS.map((model) => model.id.slice("openrouter:".length))
  )
  const authors = new Set([...enabledIds].map((id) => id.split("/")[0]))
  const relevant = data.filter((model) => {
    if (enabledIds.has(model.id)) return true
    if (
      model.id.startsWith("~") ||
      model.id.includes(":") ||
      !authors.has(model.id.split("/")[0])
    )
      return false
    const prices = rawPricingSchema.safeParse(model.pricing)
    return (
      !prices.success ||
      !Object.values(prices.data).includes(VARIABLE_TOKEN_PRICE)
    )
  })
  return relevant.length > 0 ? parseOpenRouterCatalog({ data: relevant }) : []
}

function isTextChatModel(model: OpenRouterModel): boolean {
  return (
    model.architecture.input_modalities.includes("text") &&
    model.architecture.output_modalities.includes("text") &&
    (!model.endpoints || model.endpoints.includes(CHAT_COMPLETIONS_ENDPOINT))
  )
}

function isDiscoveryCandidate(model: OpenRouterModel, today: string): boolean {
  return (
    !model.id.startsWith("~") &&
    !model.id.includes(":") &&
    isTextChatModel(model) &&
    (!model.expiration_date || model.expiration_date > today)
  )
}

function formatModel(id: string): string {
  const policy = NIRO_MODELS.find((model) => model.id === `openrouter:${id}`)
  const roles = [
    policy?.id === MODEL_DEFAULT ? "chat default" : "",
    policy?.id === TITLE_MODEL ? "title default" : "",
    policy?.free ? "Niro free tier" : "",
    policy?.recommended ? "recommended" : "",
  ].filter(Boolean)
  const safeId = id
    .replaceAll("&", "&amp;")
    .replaceAll("@", "&#64;")
    .replace(/[\\`*_{}\[\]()<>|#!]/g, "\\$&")
  const link = `https://openrouter.ai/${id.split("/").map(encodeURIComponent).join("/")}`
  return `[${safeId}](${link})${roles.length > 0 ? ` (${roles.join(", ")})` : ""}`
}
