// @vitest-environment node

import { publishCatalogReport } from "@/lib/models/catalog-issue"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { z } from "zod"

const REPOSITORY = "L8ley/niro"
const MARKER = "<!-- niro-model-catalog-check -->"
const TITLE = "Model catalog needs review"
const findings = {
  hasFindings: true,
  markdown: "## New models\n\n- openai/new-release\n",
}
const healthy = {
  hasFindings: false,
  markdown: "No catalog changes need review.\n",
}

type Issue = {
  id: number
  number: number
  title: string
  body: string | null
  state: "open" | "closed"
  html_url: string
  pull_request?: { url: string }
}

const issueUpdateSchema = z.object({
  title: z.string().optional(),
  body: z.string().optional(),
  state: z.enum(["open", "closed"]).optional(),
})

let issues: Issue[]
let writes: {
  method: string
  path: string
  body: z.infer<typeof issueUpdateSchema>
}[]
let shouldLoseCreateResponse: boolean
const fetchMock = vi.fn<typeof fetch>()

function trackedIssue(overrides: Partial<Issue> = {}): Issue {
  return {
    id: 101,
    number: 1,
    title: TITLE,
    body: `${MARKER}\n\n${findings.markdown}`,
    state: "open",
    html_url: "https://github.com/L8ley/niro/issues/1",
    ...overrides,
  }
}

beforeEach(() => {
  issues = []
  writes = []
  shouldLoseCreateResponse = false
  fetchMock.mockReset()
  fetchMock.mockImplementation(async (input, init) => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url
    )
    const method = init?.method ?? "GET"
    const issuePath = `/repos/${REPOSITORY}/issues`
    if (url.origin !== "https://api.github.com")
      throw new Error(`Unexpected GitHub host: ${url.origin}`)
    if (method === "GET" && url.pathname === issuePath) {
      const page = Number(url.searchParams.get("page") ?? "1")
      const perPage = Number(url.searchParams.get("per_page") ?? "30")
      const state = url.searchParams.get("state") ?? "open"
      const matchingIssues = issues.filter(
        (issue) => state === "all" || issue.state === state
      )
      return Response.json(
        matchingIssues.slice((page - 1) * perPage, page * perPage)
      )
    }
    if (typeof init?.body !== "string")
      throw new Error("Expected a JSON issue payload")
    const body = issueUpdateSchema.parse(JSON.parse(init.body))
    writes.push({ method, path: url.pathname, body })
    if (method === "POST" && url.pathname === issuePath) {
      if (!body.title || !body.body)
        throw new Error("Issue creation requires a title and body")
      const created = trackedIssue({
        number: issues.length + 1,
        title: body.title,
        body: body.body,
      })
      issues.push(created)
      if (shouldLoseCreateResponse) {
        shouldLoseCreateResponse = false
        throw new Error("Connection lost after GitHub created the issue")
      }
      return Response.json(created, { status: 201 })
    }
    if (method === "PATCH" && url.pathname.startsWith(`${issuePath}/`)) {
      const number = Number(url.pathname.split("/").at(-1))
      const issue = issues.find((candidate) => candidate.number === number)
      if (!issue) throw new Error(`Unknown issue: ${number}`)
      Object.assign(issue, body)
      return Response.json(issue)
    }
    throw new Error(`Unexpected GitHub request: ${method} ${url.pathname}`)
  })
  vi.stubGlobal("fetch", fetchMock)
})

afterEach(() => vi.unstubAllGlobals())

describe("catalog review issue", () => {
  it.each(["open", "closed"] as const)(
    "keeps the same %s issue after a maintainer renames it",
    async (state) => {
      issues = [
        trackedIssue({
          number: 7,
          title: "Review newly released models",
          state,
        }),
      ]

      await publishCatalogReport(findings, REPOSITORY, "test-token")

      expect(issues).toHaveLength(1)
      expect(issues[0]).toMatchObject({
        number: 7,
        title: "Review newly released models",
        state: "open",
      })
    }
  )

  it("creates one marked issue for actionable findings", async () => {
    await publishCatalogReport(findings, REPOSITORY, "test-token")

    expect(issues).toEqual([
      expect.objectContaining({
        title: TITLE,
        body: `${MARKER}\n\n${findings.markdown}`,
        state: "open",
      }),
    ])
  })

  it("does not notify again when the findings are unchanged", async () => {
    issues = [trackedIssue()]

    await publishCatalogReport(findings, REPOSITORY, "test-token")

    expect(writes).toEqual([])
    expect(issues[0].state).toBe("open")
  })

  it("can retry after losing the creation response without creating a duplicate issue", async () => {
    shouldLoseCreateResponse = true

    await expect(
      publishCatalogReport(findings, REPOSITORY, "test-token")
    ).rejects.toThrow()
    expect(issues).toHaveLength(1)

    await publishCatalogReport(findings, REPOSITORY, "test-token")

    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ title: TITLE, state: "open" })
    expect(writes.map((write) => write.method)).toEqual(["POST"])
  })

  it("updates the same issue when the findings change", async () => {
    issues = [trackedIssue()]
    const changed = {
      hasFindings: true,
      markdown: "## Price increases\n\n- openai/gpt-6-luna\n",
    }

    await publishCatalogReport(changed, REPOSITORY, "test-token")

    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({
      number: 1,
      body: `${MARKER}\n\n${changed.markdown}`,
      state: "open",
    })
    expect(
      writes.every(
        (write) => write.method === "PATCH" && write.path.endsWith("/issues/1")
      )
    ).toBe(true)
  })

  it("reopens the tracked issue rather than creating a duplicate", async () => {
    issues = [trackedIssue({ state: "closed" })]

    await publishCatalogReport(findings, REPOSITORY, "test-token")

    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ number: 1, state: "open" })
  })

  it("closes the tracked issue when all findings clear", async () => {
    issues = [trackedIssue()]

    await publishCatalogReport(healthy, REPOSITORY, "test-token")

    expect(issues).toHaveLength(1)
    expect(issues[0].state).toBe("closed")
  })

  it("leaves a healthy repository quiet", async () => {
    await publishCatalogReport(healthy, REPOSITORY, "test-token")

    expect(issues).toEqual([])
    expect(writes).toEqual([])
  })

  it("leaves an already closed healthy issue unchanged", async () => {
    issues = [trackedIssue({ state: "closed" })]

    await publishCatalogReport(healthy, REPOSITORY, "test-token")

    expect(writes).toEqual([])
  })

  it("does not overwrite an unrelated issue with the same title", async () => {
    issues = [
      trackedIssue({
        body: "A manually maintained issue without the automation marker.",
      }),
    ]

    await publishCatalogReport(findings, REPOSITORY, "test-token")

    expect(issues).toHaveLength(2)
    expect(issues[0].body).toBe(
      "A manually maintained issue without the automation marker."
    )
  })

  it("ignores matching pull requests returned by the issues endpoint", async () => {
    issues = [
      trackedIssue({
        pull_request: {
          url: "https://api.github.com/repos/L8ley/niro/pulls/1",
        },
      }),
    ]

    await publishCatalogReport(findings, REPOSITORY, "test-token")

    expect(issues).toHaveLength(2)
    expect(issues[0].body).toBe(`${MARKER}\n\n${findings.markdown}`)
    expect(writes.map((write) => write.method)).toEqual(["POST"])
  })

  it("accepts unrelated issues with no body", async () => {
    issues = [trackedIssue({ body: null })]

    await publishCatalogReport(healthy, REPOSITORY, "test-token")

    expect(writes).toEqual([])
  })

  it("finds the existing issue beyond the first page", async () => {
    issues = Array.from({ length: 100 }, (_, index) =>
      trackedIssue({
        number: index + 1,
        title: `Unrelated issue ${index + 1}`,
        body: "Unrelated work",
      })
    )
    issues.push(trackedIssue({ number: 101 }))

    await publishCatalogReport(findings, REPOSITORY, "test-token")

    expect(issues).toHaveLength(101)
    expect(writes).toEqual([])
  })

  it("refuses ambiguous ownership when multiple marked issues exist", async () => {
    issues = [trackedIssue(), trackedIssue({ number: 2 })]

    await expect(
      publishCatalogReport(findings, REPOSITORY, "test-token")
    ).rejects.toThrow()

    expect(writes).toEqual([])
  })

  it("propagates a GitHub read failure without creating or closing issues", async () => {
    fetchMock.mockImplementation(async () =>
      Response.json({ message: "Forbidden" }, { status: 403 })
    )

    await expect(
      publishCatalogReport(findings, REPOSITORY, "test-token")
    ).rejects.toThrow()

    expect(writes).toEqual([])
  })

  it("rejects malformed GitHub data before mutating anything", async () => {
    fetchMock.mockImplementation(async () =>
      Response.json([{ title: TITLE, body: MARKER }])
    )

    await expect(
      publishCatalogReport(findings, REPOSITORY, "test-token")
    ).rejects.toThrow()

    expect(writes).toEqual([])
  })

  it("does not report success when GitHub rejects an issue write", async () => {
    fetchMock
      .mockImplementationOnce(async () => Response.json([]))
      .mockImplementationOnce(async () =>
        Response.json({ message: "Write denied" }, { status: 403 })
      )

    await expect(
      publishCatalogReport(findings, REPOSITORY, "test-token")
    ).rejects.toThrow()

    expect(issues).toEqual([])
  })
})
