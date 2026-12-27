// @vitest-environment node
import { GET as checkout } from "@/app/checkout/route"
import { GET as portal } from "@/app/portal/route"
import { NextRequest } from "next/server"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/supabase/config", () => ({
  supabaseUrl: "https://project.supabase.test",
}))

const { getClaims, getProfile } = vi.hoisted(() => ({
  getClaims: vi.fn(),
  getProfile: vi.fn(),
}))
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims },
    from: () => ({
      select: () => ({ eq: () => ({ single: getProfile }) }),
    }),
  }),
}))

const userId = "11111111-1111-4111-8111-111111111111"
const claims = { sub: userId, email: "buyer@example.test" }
const profile = {
  premium: false,
  stripe_customer_id: null,
  stripe_sync_version: 0,
}
const price = {
  id: "price_premium",
  product: "prod_premium",
  active: true,
  currency: "usd",
  unit_amount: 1500,
  transform_quantity: null,
  recurring: { interval: "month", interval_count: 1, usage_type: "licensed" },
}
const checkoutUrl = "https://checkout.stripe.com/session"
const portalUrl = "https://billing.stripe.com/session"
const request = (path: string) => new NextRequest("https://niro.example" + path)
const fetchFixture = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubEnv("STRIPE_MANAGED_PAYMENTS", undefined)
  vi.stubEnv("STRIPE_PRICE_ID", price.id)
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fixture")
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_fixture")
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-admin")
  getClaims.mockResolvedValue({ data: { claims } })
  getProfile.mockResolvedValue({ data: profile, error: null })
  vi.stubGlobal("fetch", fetchFixture.mockReset())
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function createSession() {
  fetchFixture
    .mockResolvedValueOnce(Response.json(price))
    .mockResolvedValueOnce(Response.json({ id: "cus_buyer" }))
    .mockResolvedValueOnce(Response.json([{ stripe_customer_id: "cus_buyer" }]))
    .mockResolvedValueOnce(Response.json({ url: checkoutUrl }))
}

function formAt(path: string) {
  const call = fetchFixture.mock.calls.find(
    ([url, init]) =>
      init?.method === "POST" && new URL(String(url)).pathname === path
  )
  if (!call) throw new Error("Missing request to " + path)
  return Object.fromEntries(new URLSearchParams(String(call[1]?.body)))
}

it("links the authenticated customer before checkout and ignores caller-supplied identity and price", async () => {
  createSession()
  const response = await checkout(
    request("/checkout?price=forged&customer=cus_other&metadata=forged")
  )
  expect(response.headers.get("location")).toBe(checkoutUrl)
  expect(formAt("/v1/customers")).toMatchObject({ email: claims.email })
  const [, customer, link] = fetchFixture.mock.calls
  expect(new Headers(customer[1]?.headers).get("idempotency-key")).toBeTruthy()
  const query = new URL(String(link[0])).searchParams
  expect(query.get("id")).toBe("eq." + userId)
  expect(query.get("stripe_customer_id")).toBe("is.null")
  expect(link[1]?.method).toBe("PATCH")
  expect(JSON.parse(String(link[1]?.body))).toEqual({
    stripe_customer_id: "cus_buyer",
  })
  expect(formAt("/v1/checkout/sessions")).toEqual({
    mode: "subscription",
    "managed_payments[enabled]": "false",
    currency: "usd",
    "adaptive_pricing[enabled]": "false",
    customer: "cus_buyer",
    client_reference_id: userId,
    "line_items[0][price]": price.id,
    "line_items[0][quantity]": "1",
    success_url: "https://niro.example/?checkout=success",
    cancel_url: "https://niro.example/",
  })
})

it("lets Managed Payments control currency conversion and tax at Checkout", async () => {
  vi.stubEnv("STRIPE_MANAGED_PAYMENTS", "true")
  createSession()
  const response = await checkout(request("/checkout"))
  expect(response.headers.get("location")).toBe(checkoutUrl)
  const form = formAt("/v1/checkout/sessions")
  expect(form).toMatchObject({
    mode: "subscription",
    "managed_payments[enabled]": "true",
    customer: "cus_buyer",
    "line_items[0][price]": price.id,
    "line_items[0][quantity]": "1",
  })
  expect(form).not.toHaveProperty("currency")
  expect(form).not.toHaveProperty("adaptive_pricing[enabled]")
  expect(form).not.toHaveProperty("automatic_tax[enabled]")
})

it("uses standard Checkout when the Managed Payments setting is blank", async () => {
  vi.stubEnv("STRIPE_MANAGED_PAYMENTS", "")
  createSession()
  const response = await checkout(request("/checkout"))
  expect(response.headers.get("location")).toBe(checkoutUrl)
  expect(formAt("/v1/checkout/sessions")).toMatchObject({
    "managed_payments[enabled]": "false",
  })
})

it("refuses to sell under the wrong merchant when the mode is invalid", async () => {
  vi.stubEnv("STRIPE_MANAGED_PAYMENTS", "typo")
  expect((await checkout(request("/checkout"))).status).toBe(503)
  expect(fetchFixture).not.toHaveBeenCalled()
})

it.each([
  [
    "/c/8a7f24f6-6447-47d5-b919-2d0ddcfcb582",
    "/c/8a7f24f6-6447-47d5-b919-2d0ddcfcb582",
  ],
  ["/p/notes", "/p/notes"],
  ["//external.example", "/"],
  ["/c/../../elsewhere", "/"],
  ["/\\external.example", "/"],
])("preserves the model on both safe returns for %s", async (path, target) => {
  createSession()
  await checkout(
    request(
      "/checkout?returnTo=" +
        encodeURIComponent(path) +
        "&requestedModel=org%2Fmodel"
    )
  )
  const destination =
    "https://niro.example" + target + "?requestedModel=org%2Fmodel"
  expect(formAt("/v1/checkout/sessions")).toMatchObject({
    cancel_url: destination,
    success_url: destination + "&checkout=success",
  })
})

it("returns to the public address when the server is behind a proxy", async () => {
  const proxied = (path: string) =>
    new NextRequest("https://localhost:3000" + path, {
      headers: { host: "niro.example" },
    })

  createSession()
  await checkout(proxied("/checkout?returnTo=/p/notes"))
  expect(formAt("/v1/checkout/sessions")).toMatchObject({
    cancel_url: "https://niro.example/p/notes",
    success_url: "https://niro.example/p/notes?checkout=success",
  })

  fetchFixture
    .mockResolvedValueOnce(Response.json(price))
    .mockResolvedValueOnce(Response.json({ id: "cus_buyer" }))
    .mockResolvedValueOnce(Response.json([]))
  const relinked = await checkout(proxied("/checkout?returnTo=/p/notes"))
  expect(relinked.headers.get("location")).toBe(
    "https://niro.example/checkout?returnTo=/p/notes"
  )

  getProfile.mockResolvedValue({
    data: { ...profile, premium: true, stripe_customer_id: "cus_buyer" },
  })
  const subscribed = await checkout(proxied("/checkout"))
  expect(subscribed.headers.get("location")).toBe("https://niro.example/portal")
  fetchFixture.mockResolvedValueOnce(Response.json({ url: portalUrl }))
  await portal(proxied("/portal"))
  expect(formAt("/v1/billing_portal/sessions").return_url).toBe(
    "https://niro.example"
  )

  getClaims.mockResolvedValue({ data: null })
  for (const route of [checkout, portal]) {
    expect((await route(proxied("/"))).headers.get("location")).toBe(
      "https://niro.example/auth"
    )
  }
})

it.each([null, { ...claims, is_anonymous: true }])(
  "requires sign-in for checkout and the portal",
  async (account) => {
    getClaims.mockResolvedValue({ data: account && { claims: account } })
    for (const route of [checkout, portal]) {
      expect((await route(request("/"))).headers.get("location")).toBe(
        "https://niro.example/auth"
      )
    }
    expect(fetchFixture).not.toHaveBeenCalled()
  }
)

it.each(["STRIPE_SECRET_KEY", "STRIPE_PRICE_ID", "STRIPE_WEBHOOK_SECRET"])(
  "disables billing without %s",
  async (name) => {
    vi.stubEnv(name, "")
    for (const route of [checkout, portal]) {
      expect((await route(request("/"))).status).toBe(503)
    }
    expect(fetchFixture).not.toHaveBeenCalled()
  }
)

it("doesn't accept live credentials in previews", async () => {
  vi.stubEnv("VERCEL_ENV", "preview")
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_fixture")
  expect((await checkout(request("/checkout"))).status).toBe(503)
  expect(fetchFixture).not.toHaveBeenCalled()
})

it.each([
  { unit_amount: 2500 },
  { currency: "eur" },
  { recurring: null },
  { transform_quantity: { divide_by: 10, round: "down" } },
])("refuses a misconfigured price %j", async (changes) => {
  fetchFixture.mockResolvedValueOnce(Response.json({ ...price, ...changes }))
  expect((await checkout(request("/checkout"))).status).toBe(503)
  expect(fetchFixture).toHaveBeenCalledOnce()
})

const items = { data: [{ price }] }

const openCheckout = {
  id: "cs_pending",
  url: "https://checkout.stripe.com/pending",
  mode: "subscription",
  customer: "cus_returning",
  client_reference_id: userId,
  cancel_url: "https://niro.example/",
  success_url: "https://niro.example/?checkout=success",
  line_items: { data: [{ price, quantity: 1 }] },
  status: "open",
}

function retryCheckout(status: string | null, sessions: object[]) {
  getProfile.mockResolvedValue({
    data: { ...profile, stripe_customer_id: "cus_returning" },
  })
  fetchFixture
    .mockResolvedValueOnce(Response.json(price))
    .mockResolvedValueOnce(
      Response.json({
        data: status ? [{ id: "sub_first", status, items }] : [],
        has_more: false,
      })
    )
    .mockResolvedValueOnce(Response.json({ data: sessions, has_more: false }))
    .mockResolvedValueOnce(Response.json({ url: checkoutUrl }))
  return checkout(request("/checkout"))
}

it.each([null, "incomplete"])(
  "resumes the matching open checkout for %s",
  async (status) => {
    const result = await retryCheckout(status, [openCheckout])
    expect(result.headers.get("location")).toBe(openCheckout.url)
    const query = new URL(String(fetchFixture.mock.calls[2][0])).searchParams
    expect(query.get("status")).toBe("open")
    expect(query.get("expand[0]")).toBe("data.line_items")
    if (status) expect(query.get("subscription")).toBe("sub_first")
    else expect(query.get("customer")).toBe("cus_returning")
  }
)

it("resumes a pending Managed Payments checkout started in a different chat", async () => {
  vi.stubEnv("STRIPE_MANAGED_PAYMENTS", "true")
  const result = await retryCheckout("incomplete", [
    {
      ...openCheckout,
      managed_payments: { enabled: true },
      cancel_url: "https://niro.example/c/chat",
      success_url: "https://niro.example/c/chat?checkout=success",
    },
  ])
  expect(result.headers.get("location")).toBe(openCheckout.url)
})

it.each(["past_due", "unpaid", "paused"])(
  "sends a customer with a %s subscription to the portal instead of selling another",
  async (status) => {
    const result = await retryCheckout(status, [])
    expect(result.headers.get("location")).toBe("https://niro.example/portal")
  }
)

it("holds off on a second charge while Stripe processes the initial payment", async () => {
  const result = await retryCheckout("incomplete", [])
  expect(result.headers.get("location")).toBe("https://niro.example/portal")
  expect(fetchFixture).toHaveBeenCalledTimes(3)
})

it.each(["canceled", "incomplete_expired"])(
  "starts fresh after %s without reusing unrelated sessions",
  async (status) => {
    const result = await retryCheckout(status, [
      { ...openCheckout, customer: "cus_other" },
      { ...openCheckout, client_reference_id: "another" },
      { ...openCheckout, managed_payments: { enabled: true } },
      { ...openCheckout, cancel_url: "https://niro.example/p/another" },
      {
        ...openCheckout,
        line_items: { data: [{ price: { id: "price_other" }, quantity: 1 }] },
      },
    ])
    expect(result.headers.get("location")).toBe(checkoutUrl)
    expect(formAt("/v1/checkout/sessions").customer).toBe("cus_returning")
  }
)

it("doesn't start a second subscription while the first webhook is in flight", async () => {
  getProfile.mockResolvedValue({
    data: { ...profile, stripe_customer_id: "cus_buyer" },
  })
  fetchFixture
    .mockResolvedValueOnce(Response.json(price))
    .mockResolvedValueOnce(
      Response.json({ data: [{ status: "active", items }], has_more: false })
    )
  expect((await checkout(request("/checkout"))).headers.get("location")).toBe(
    "https://niro.example/portal"
  )
})

it.each([
  ["doesn't sell a second subscription after a price change", price.product],
  ["sells Premium to a subscriber of another product", "prod_other"],
])("%s", async (_name, product) => {
  getProfile.mockResolvedValue({
    data: { ...profile, stripe_customer_id: "cus_buyer" },
  })
  const subscription = {
    status: "active",
    items: { data: [{ price: { id: "price_earlier", product } }] },
  }
  fetchFixture.mockImplementation(async (input, init) => {
    const { pathname, searchParams } = new URL(String(input))
    if (pathname === "/v1/prices/" + price.id) return Response.json(price)
    if (pathname === "/v1/subscriptions") {
      const priceFilter = searchParams.get("price")
      const isListed = !priceFilter || priceFilter === "price_earlier"
      return Response.json({
        data: isListed ? [subscription] : [],
        has_more: false,
      })
    }
    return init?.method === "GET"
      ? Response.json({ data: [], has_more: false })
      : Response.json({ url: checkoutUrl })
  })
  const response = await checkout(request("/checkout"))
  expect(response.headers.get("location")).toBe(
    product === price.product ? "https://niro.example/portal" : checkoutUrl
  )
})

it("opens the portal only for the authenticated user's stored customer", async () => {
  getProfile.mockResolvedValue({
    data: { ...profile, premium: true, stripe_customer_id: "cus_buyer" },
  })
  fetchFixture.mockResolvedValueOnce(Response.json({ url: portalUrl }))
  const response = await portal(
    request("/portal?customer=cus_other&returnTo=https://external.example")
  )
  expect(response.headers.get("location")).toBe(portalUrl)
  expect(formAt("/v1/billing_portal/sessions")).toEqual({
    customer: "cus_buyer",
    return_url: "https://niro.example",
  })
})

it("cannot open a portal or charge again for an unlinked Premium account", async () => {
  getProfile.mockResolvedValue({ data: { ...profile, premium: true } })
  expect((await portal(request("/portal?customer=cus_other"))).status).toBe(404)
  expect((await checkout(request("/checkout"))).headers.get("location")).toBe(
    "https://niro.example/"
  )
  expect(fetchFixture).not.toHaveBeenCalled()
})

it("rechecks a customer linked by another tab without overwriting it", async () => {
  fetchFixture
    .mockResolvedValueOnce(Response.json(price))
    .mockResolvedValueOnce(Response.json({ id: "cus_buyer" }))
    .mockResolvedValueOnce(Response.json([]))
  const path = "/checkout?returnTo=/c/example"
  const response = await checkout(request(path))
  expect(response.headers.get("location")).toBe("https://niro.example" + path)
  expect(fetchFixture).toHaveBeenCalledTimes(3)
})

it("reuses the same Checkout session key for simultaneous requests to the same destination", async () => {
  vi.useFakeTimers({ toFake: ["Date"] })
  getProfile.mockResolvedValue({
    data: { ...profile, stripe_customer_id: "cus_buyer" },
  })
  const sessionKeys = new Set<string>()
  fetchFixture.mockImplementation(async (input, init) => {
    const { pathname } = new URL(String(input))
    if (pathname === "/v1/prices/" + price.id) return Response.json(price)
    if (
      pathname === "/v1/subscriptions" ||
      (pathname === "/v1/checkout/sessions" && init?.method === "GET")
    )
      return Response.json({ data: [], has_more: false })
    if (pathname !== "/v1/checkout/sessions")
      throw new Error("Unexpected Stripe request")
    const key = new Headers(init?.headers).get("idempotency-key")
    if (!key) throw new Error("Missing idempotency key")
    sessionKeys.add(key)
    return Response.json({ url: checkoutUrl })
  })
  const responses = await Promise.all([
    checkout(request("/checkout")),
    checkout(request("/checkout")),
  ])
  expect(responses.map((response) => response.headers.get("location"))).toEqual(
    [checkoutUrl, checkoutUrl]
  )
  expect(sessionKeys.size).toBe(1)
  await checkout(request("/checkout?returnTo=/p/notes"))
  expect(sessionKeys.size).toBe(2)
})
