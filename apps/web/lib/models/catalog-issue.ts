import { z } from "zod"
import {
  catalogCheckReportSchema,
  type CatalogCheckReport,
} from "./catalog-check"

const ISSUE_TITLE = "Model catalog needs review"
const ISSUE_MARKER = "<!-- niro-model-catalog-check -->"
const GITHUB_PAGE_SIZE = 100
const GITHUB_REQUEST_TIMEOUT_MS = 10_000

const issueSchema = z.object({
  number: z.number().int().positive(),
  title: z.string(),
  body: z.string().nullable(),
  state: z.enum(["open", "closed"]),
  pull_request: z.unknown().optional(),
})

const repositorySchema = z
  .string()
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]*\/[a-zA-Z0-9_.-]+$/)

export async function publishCatalogReport(
  report: CatalogCheckReport,
  repository: string,
  token: string
): Promise<void> {
  const validatedReport = catalogCheckReportSchema.parse(report)
  const repositoryName = repositorySchema.parse(repository)
  const githubToken = z.string().min(1).parse(token)
  const issuesUrl = `https://api.github.com/repos/${repositoryName}/issues`
  const trackedIssues: z.infer<typeof issueSchema>[] = []

  async function githubRequest(
    url: string,
    init?: RequestInit
  ): Promise<Response> {
    const response = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${githubToken}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      signal: AbortSignal.timeout(GITHUB_REQUEST_TIMEOUT_MS),
    })
    if (!response.ok)
      throw new Error(`GitHub catalog issue request failed: ${response.status}`)
    return response
  }

  for (let page = 1; ; page++) {
    const response = await githubRequest(
      `${issuesUrl}?state=all&per_page=${GITHUB_PAGE_SIZE}&page=${page}`
    )
    const issues = z.array(issueSchema).parse(await response.json())
    trackedIssues.push(
      ...issues.filter(
        (issue) =>
          !("pull_request" in issue) && issue.body?.includes(ISSUE_MARKER)
      )
    )
    if (issues.length < GITHUB_PAGE_SIZE) break
  }

  if (trackedIssues.length > 1)
    throw new Error(
      "Multiple managed catalog issues exist; resolve duplicate ownership first"
    )
  const issue = trackedIssues[0]
  const body = `${ISSUE_MARKER}\n\n${validatedReport.markdown}`

  if (!validatedReport.hasFindings) {
    if (issue?.state === "open") {
      await githubRequest(`${issuesUrl}/${issue.number}`, {
        method: "PATCH",
        body: JSON.stringify({ state: "closed", body }),
      })
    }
    return
  }

  if (!issue) {
    await githubRequest(issuesUrl, {
      method: "POST",
      body: JSON.stringify({ title: ISSUE_TITLE, body }),
    })
    return
  }

  if (issue.state === "open" && issue.body === body) return
  await githubRequest(`${issuesUrl}/${issue.number}`, {
    method: "PATCH",
    body: JSON.stringify({ state: "open", body }),
  })
}
