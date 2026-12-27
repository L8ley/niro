import { allFeatures, noFeatures } from "@/__tests__/features"
import { CONNECTOR_TOOLKITS } from "@/lib/connectors/definitions"
import { getFeatures } from "@/lib/features"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const authConfigNames = CONNECTOR_TOOLKITS.map(
  (toolkit) => `COMPOSIO_AUTH_CONFIG_${toolkit.toUpperCase()}`
)
const names = [
  "EXA_API_KEY",
  "OPENAI_API_KEY",
  "MEM0_API_KEY",
  "COMPOSIO_API_KEY",
  ...authConfigNames,
]

beforeEach(() => names.forEach((name) => vi.stubEnv(name, "")))
afterEach(() => vi.unstubAllEnvs())

it("turns every optional feature off without keys", () => {
  expect(getFeatures()).toEqual(noFeatures)
})

it("turns every optional feature on when all keys are set", () => {
  names.forEach((name) => vi.stubEnv(name, "test-key"))

  expect(getFeatures()).toEqual(allFeatures)
})

it("offers only connectors that have their own auth config", () => {
  vi.stubEnv("COMPOSIO_API_KEY", "test-key")
  vi.stubEnv("COMPOSIO_AUTH_CONFIG_NOTION", "auth-notion")
  expect(getFeatures().connectors).toEqual(["notion"])

  vi.stubEnv("COMPOSIO_API_KEY", "")
  expect(getFeatures().connectors).toEqual([])
})
