import { getSources } from "@/app/components/chat/get-sources"
import type { UIMessage } from "ai"
import { expect, it } from "vitest"

type Part = UIMessage["parts"][number]

const tool = (
  name: string,
  output: unknown,
  state: "output-available" | "input-available" = "output-available"
) =>
  ({
    type: `tool-${name}`,
    toolCallId: name,
    state,
    input: {},
    ...(state === "output-available" && { output }),
  }) as Part

const page = (name: string) => ({
  url: `https://example.org/${name}`,
  title: name,
})

it("collects cited pages from every finished tool and source, in order", () => {
  const sources = getSources([
    { type: "text", text: "Answer" },
    tool("webSearch", [page("one"), page("two")]),
    { type: "source-url", sourceId: "s", ...page("three") },
    tool("getWebContents", page("four")),
  ])

  expect(sources).toMatchObject(["one", "two", "three", "four"].map(page))
})

it("leaves out anything that isn't a page the reply relied on", () => {
  expect(
    getSources([
      tool("webSearch", [page("pending")], "input-available"),
      tool("generateImage", { url: "https://example.org/image.webp" }),
      tool("webSearch", [{ title: "No address" }, { url: "" }, null]),
      tool("GMAIL_FETCH_EMAILS", "No results"),
      {
        type: "source-document",
        sourceId: "d",
        title: "Notes",
        mediaType: "text/plain",
      },
    ])
  ).toEqual([])
})

it("lists a page once, with its title wherever that turns up", () => {
  const { url } = page("one")

  expect(
    getSources([
      tool("getWebContents", { url }),
      tool("webSearch", [page("two"), page("one")]),
    ])
  ).toEqual([page("one"), page("two")])
})
