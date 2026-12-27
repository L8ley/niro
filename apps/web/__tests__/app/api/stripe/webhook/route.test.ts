// @vitest-environment node
import { POST } from "@/app/api/stripe/webhook/route"
import Stripe from "stripe"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/supabase/config", () => ({
  supabaseUrl: "https://project.supabase.test",
}))

const secret = "whsec_fixture"
const key = "sk_test_fixture"
const stripe = new Stripe(key)
const customer = "cus_buyer"
const price = "price_premium"
const product = "prod_premium"
const url = "https://niro.example/api/stripe/webhook"
const event = {
  id: "evt_one",
  object: "event",
  type: "customer.subscription.updated",
  livemode: false,
  data: {
    object: { customer, status: "active", metadata: { user_id: "other" } },
  },
}
const fetchFixture = vi.fn<typeof fetch>()

function signedRequest(payload: string, timestamp?: number) {
  const signature = stripe.webhooks.generateTestHeaderString({
    secret,
    payload,
    timestamp,
  })
  return new Request(url, {
    method: "POST",
    headers: { "stripe-signature": signature },
    body: payload,
  })
}

function deliver(
  changes: Partial<Omit<typeof event, "data">> & { data?: object } = {}
) {
  return POST(signedRequest(JSON.stringify({ ...event, ...changes }, null, 2)))
}

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", key)
  vi.stubEnv("STRIPE_PRICE_ID", price)
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", secret)
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-admin")
  vi.stubGlobal("fetch", fetchFixture.mockReset())
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it("rejects missing, tampered and expired signatures before touching either service", async () => {
  const body = JSON.stringify(event)
  const missing = new Request(url, { method: "POST", body })
  const tampered = new Request(url, {
    method: "POST",
    headers: signedRequest(body).headers,
    body: body + " ",
  })
  for (const req of [
    missing,
    tampered,
    signedRequest(body, 1),
    signedRequest("{"),
  ]) {
    expect((await POST(req)).status).toBe(400)
  }
  expect(fetchFixture).not.toHaveBeenCalled()
})

it("rejects signed subscription events without a valid customer", async () => {
  for (const customer of [null, "unrelated", { id: "" }]) {
    expect((await deliver({ data: { object: { customer } } })).status).toBe(400)
  }
  expect(fetchFixture).not.toHaveBeenCalled()
})

it("fails closed without the signing secret or for an event from the wrong mode", async () => {
  expect((await deliver({ livemode: true })).status).toBe(400)
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "")
  expect((await deliver()).status).toBe(503)
  expect(fetchFixture).not.toHaveBeenCalled()
})

it("ignores unrelated events and never links by supplied metadata", async () => {
  expect((await deliver({ type: "invoice.paid" })).ok).toBe(true)
  expect(
    (
      await deliver({
        type: "checkout.session.completed",
        data: { object: { mode: "payment" } },
      })
    ).ok
  ).toBe(true)
  expect(fetchFixture).not.toHaveBeenCalled()
  fetchFixture.mockResolvedValueOnce(Response.json([]))
  expect((await deliver()).ok).toBe(true)
  expect(fetchFixture).toHaveBeenCalledOnce()
  expect(
    new URL(String(fetchFixture.mock.calls[0][0])).searchParams.get(
      "stripe_customer_id"
    )
  ).toBe("eq." + customer)
})

function profile(version = 0) {
  return Response.json([{ stripe_sync_version: version }])
}

function configuredPrice() {
  return Response.json({ id: price, product })
}

const items = { data: [{ price: { id: price, product } }] }

function subscriptions(...statuses: string[]) {
  return Response.json({
    data: statuses.map((status) => ({ status, items })),
    has_more: false,
  })
}

function lastUpdate() {
  const update = fetchFixture.mock.calls.findLast(
    ([, init]) => init?.method === "PATCH"
  )
  if (!update) throw new Error("Missing profile update")
  return {
    query: new URL(String(update[0])).searchParams,
    body: JSON.parse(String(update[1]?.body)),
  }
}

it.each([
  ["customer.subscription.created", "trialing", true],
  ["customer.subscription.updated", "active", true],
  ["customer.subscription.updated", "past_due", false],
  ["customer.subscription.updated", "incomplete", false],
  ["customer.subscription.updated", "unpaid", false],
  ["customer.subscription.paused", "paused", false],
  ["customer.subscription.resumed", "active", true],
  ["customer.subscription.deleted", "canceled", false],
])(
  "applies current %s state for %s only to the linked account",
  async (type, status, premium) => {
    fetchFixture
      .mockResolvedValueOnce(profile(5))
      .mockResolvedValueOnce(configuredPrice())
      .mockResolvedValueOnce(subscriptions(status))
      .mockResolvedValueOnce(Response.json([{ premium }]))
    expect((await deliver({ type })).ok).toBe(true)
    const list = new URL(String(fetchFixture.mock.calls[2][0]))
    expect(list.pathname).toBe("/v1/subscriptions")
    expect(list.searchParams.get("customer")).toBe(customer)
    const update = lastUpdate()
    expect(update.query.get("stripe_customer_id")).toBe("eq." + customer)
    expect(update.query.get("stripe_sync_version")).toBe("eq.5")
    expect(update.body).toEqual({ premium, stripe_sync_version: 6 })
  }
)

it.each([
  ["keeps Premium for a subscriber on an earlier price", product, true],
  ["ignores a subscription to another product", "prod_other", false],
])("%s", async (_name, subscribedProduct, premium) => {
  const subscription = {
    status: "active",
    items: {
      data: [{ price: { id: "price_earlier", product: subscribedProduct } }],
    },
  }
  fetchFixture.mockImplementation(async (input, init) => {
    const { pathname, searchParams } = new URL(String(input))
    if (pathname === "/v1/prices/" + price) return configuredPrice()
    if (pathname === "/v1/subscriptions") {
      const priceFilter = searchParams.get("price")
      const isListed = !priceFilter || priceFilter === "price_earlier"
      return Response.json({
        data: isListed ? [subscription] : [],
        has_more: false,
      })
    }
    return init?.method === "PATCH" ? Response.json([{ premium }]) : profile()
  })
  expect((await deliver()).ok).toBe(true)
  expect(lastUpdate().body.premium).toBe(premium)
})

it("keeps a second qualifying subscription on a later page despite a late cancellation", async () => {
  fetchFixture
    .mockResolvedValueOnce(profile())
    .mockResolvedValueOnce(configuredPrice())
    .mockResolvedValueOnce(
      Response.json({
        data: [{ id: "sub_due", status: "past_due", items }],
        has_more: true,
      })
    )
    .mockResolvedValueOnce(
      Response.json({
        data: [
          {
            id: "sub_active",
            status: "active",
            cancel_at_period_end: true,
            items,
          },
        ],
        has_more: false,
      })
    )
    .mockResolvedValueOnce(Response.json([{ premium: true }]))
  expect((await deliver({ type: "customer.subscription.deleted" })).ok).toBe(
    true
  )
  expect(lastUpdate().body.premium).toBe(true)
})

it("reconciles repeated checkout events without granting access just for completion", async () => {
  for (const version of [0, 1]) {
    fetchFixture
      .mockResolvedValueOnce(profile(version))
      .mockResolvedValueOnce(configuredPrice())
      .mockResolvedValueOnce(subscriptions())
      .mockResolvedValueOnce(Response.json([{ premium: false }]))
    const result = await deliver({
      type: "checkout.session.completed",
      data: { object: { mode: "subscription", customer: { id: customer } } },
    })
    expect(result.ok).toBe(true)
    expect(lastUpdate().body.premium).toBe(false)
  }
})

it("clears a deleted customer and acknowledges a redelivery after unlinking", async () => {
  const deletion = {
    type: "customer.deleted",
    data: { object: { id: customer } },
  }
  fetchFixture
    .mockResolvedValueOnce(profile())
    .mockResolvedValueOnce(Response.json([{ premium: false }]))
    .mockResolvedValueOnce(Response.json([]))
  expect((await deliver(deletion)).ok).toBe(true)
  expect(lastUpdate().body).toMatchObject({
    premium: false,
    stripe_customer_id: null,
  })
  expect((await deliver(deletion)).ok).toBe(true)
  expect(fetchFixture).toHaveBeenCalledTimes(3)
})

it.each([
  {
    name: "grants Premium when an outdated read is saved before the payment",
    types: [
      "customer.subscription.created",
      "customer.subscription.updated",
      "checkout.session.completed",
    ],
    outdated: "incomplete",
    current: "active",
    isOutdatedSavedFirst: true,
    premium: true,
  },
  {
    name: "removes Premium when an outdated read finishes after the cancellation",
    types: ["customer.subscription.updated", "customer.subscription.deleted"],
    outdated: "active",
    current: "canceled",
    isOutdatedSavedFirst: false,
    premium: false,
  },
])("$name", async (overlap) => {
  const { types, outdated, current, isOutdatedSavedFirst, premium } = overlap
  const row = { premium: !premium, stripe_sync_version: 0 }
  let profileReads = 0
  let subscriptionReads = 0
  fetchFixture.mockImplementation(async (input, init) => {
    const { pathname, searchParams } = new URL(String(input))
    if (pathname === "/v1/prices/" + price) return configuredPrice()
    if (pathname === "/v1/subscriptions") {
      const isOutdated = ++subscriptionReads === 1
      const isSavedFirst = isOutdated === isOutdatedSavedFirst
      await vi.waitUntil(() =>
        isSavedFirst
          ? profileReads >= types.length
          : row.stripe_sync_version > 0
      )
      return subscriptions(isOutdated ? outdated : current)
    }
    if (init?.method !== "PATCH") {
      profileReads++
      return profile(row.stripe_sync_version)
    }
    const expectedVersion = searchParams.get("stripe_sync_version")
    if (expectedVersion !== "eq." + row.stripe_sync_version) {
      return Response.json([])
    }
    Object.assign(row, JSON.parse(String(init.body)))
    return Response.json([{ premium: row.premium }])
  })
  const responses = await Promise.all(
    types.map((type) =>
      deliver({ type, data: { object: { customer, mode: "subscription" } } })
    )
  )
  expect(responses.every(({ ok }) => ok)).toBe(true)
  expect(row).toEqual({ premium, stripe_sync_version: types.length })
})

it("leaves the retry to Stripe when other deliveries keep winning", async () => {
  fetchFixture.mockImplementation(async (input, init) => {
    const { pathname } = new URL(String(input))
    if (pathname === "/v1/prices/" + price) return configuredPrice()
    if (pathname === "/v1/subscriptions") return subscriptions("active")
    return init?.method === "PATCH" ? Response.json([]) : profile()
  })
  expect((await deliver()).status).toBe(500)
})

it("requests a retry on database and Stripe failures", async () => {
  const failure = () =>
    Response.json({ message: "private failure" }, { status: 400 })
  fetchFixture
    .mockResolvedValueOnce(failure())
    .mockResolvedValueOnce(profile())
    .mockResolvedValueOnce(
      Response.json(
        {
          error: { type: "invalid_request_error", message: "private failure" },
        },
        { status: 400 }
      )
    )
    .mockResolvedValueOnce(profile())
    .mockResolvedValueOnce(configuredPrice())
    .mockResolvedValueOnce(subscriptions("active"))
    .mockResolvedValueOnce(failure())
    .mockResolvedValueOnce(profile(1))
    .mockResolvedValueOnce(configuredPrice())
    .mockResolvedValueOnce(subscriptions())
    .mockResolvedValueOnce(Response.json([{ premium: false }]))
  for (let attempt = 0; attempt < 3; attempt++) {
    const result = await deliver()
    expect(result.status).toBe(500)
    expect(await result.text()).not.toContain("private failure")
  }
  expect((await deliver()).ok).toBe(true)
  expect(lastUpdate().body.premium).toBe(false)
})
