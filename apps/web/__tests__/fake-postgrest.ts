/** Answers a Supabase table request the way the real API does for these rows. */
export function respondWithRows(
  init: RequestInit | undefined,
  rows: object[]
): Response {
  const headers = new Headers(init?.headers)

  if (headers.get("Accept")?.includes("vnd.pgrst.object")) {
    if (rows.length === 1) return Response.json(rows[0])
    return Response.json(
      {
        code: "PGRST116",
        message: "Cannot coerce the result to a single JSON object",
        details: `The result contains ${rows.length} rows`,
        hint: null,
      },
      { status: 406 }
    )
  }

  const isWrite = init?.method !== undefined && init.method !== "GET"
  if (isWrite && !headers.get("Prefer")?.includes("return=representation")) {
    return new Response(null, { status: 204 })
  }
  return Response.json(rows)
}
