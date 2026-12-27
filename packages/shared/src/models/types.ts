export type ModelConfig = {
  id: string
  name: string
  description?: string

  provider: string
  providerId: string
  /** Who made the model. `provider` is who serves it. */
  baseProviderId: string

  contextWindow?: number
  /** US dollars per million tokens, like `outputCost`. */
  inputCost?: number
  outputCost?: number
  priceUnit?: string

  vision?: boolean
  audio?: boolean
  tools?: boolean
  reasoning?: boolean

  apiDocs?: string
  modelPage?: string

  recommended?: boolean
  /** Set in the browser, where the person's plan and saved key are known. */
  accessible?: boolean
}
