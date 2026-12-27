import "@/__tests__/ui-sdk-setup"
import { Conversation } from "@/app/components/chat/conversation"
import { MotionConfigProvider } from "@/components/motion-config-provider"
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import type { UIMessage } from "ai"
import type { ComponentProps } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ showToolInvocations: true, toast: vi.fn() }))

vi.mock("@/lib/toast", () => ({ toast: mocks.toast }))
vi.mock("@/lib/user-preference-store/provider", () => ({
  useUserPreferences: () => ({
    preferences: { showToolInvocations: mocks.showToolInvocations },
  }),
}))
vi.mock("@/lib/model-store/provider", () => ({
  useModelCatalog: () => ({ models: [{ id: "model-1", name: "Model One" }] }),
}))
vi.mock("@/lib/projects/use-projects", () => ({
  useProjects: () => ({ data: [{ id: "project-1", name: "Garden" }] }),
}))

type Parts = UIMessage["parts"]
type Props = ComponentProps<typeof Conversation>

const user = (value: string, id = "q1"): UIMessage => ({
  id,
  role: "user",
  parts: [{ type: "text", text: value }],
})
const reply = (parts: Parts | string, id = "a1"): UIMessage => ({
  id,
  role: "assistant",
  metadata: { model: "model-1" },
  parts: typeof parts === "string" ? [{ type: "text", text: parts }] : parts,
})
const search = (state: "input-available" | "output-available"): Parts[number] =>
  ({
    type: "tool-webSearch",
    toolCallId: "search",
    state,
    input: { query: "lisbon" },
    ...(state === "output-available" && {
      output: [
        {
          url: "https://www.example.org/lisbon",
          title: "Lisbon guide",
          snippet: "Seven hills",
        },
      ],
    }),
  }) as Parts[number]
const failedRead = {
  type: "tool-getWebContents",
  toolCallId: "read",
  state: "output-error",
  input: { urls: ["https://example.org/closed"] },
  errorText: "The page refused to load",
} as Parts[number]

function view(messages: UIMessage[], props: Partial<Props> = {}) {
  return (
    <MotionConfigProvider>
      <Conversation
        messages={messages}
        onDelete={vi.fn()}
        onEdit={vi.fn()}
        onReload={vi.fn()}
        {...props}
      />
    </MotionConfigProvider>
  )
}

const show = (messages: UIMessage[], props?: Partial<Props>) =>
  render(view(messages, props))

beforeEach(() => {
  mocks.showToolInvocations = true
  mocks.toast.mockClear()
  vi.spyOn(window, "scrollTo").mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("your message", () => {
  function edit(value: string, props?: Partial<Props>) {
    const onEdit = vi.fn()
    show([user("Before"), reply("Answer")], { onEdit, ...props })
    fireEvent.click(screen.getByRole("button", { name: "Edit" }))
    const box = screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "Edit message",
    })
    expect(box.value).toBe("Before")
    expect(document.activeElement).toBe(box)
    fireEvent.input(box, { target: { value } })
    return { box, onEdit }
  }

  it("saves an edit with Enter but not with Shift+Enter", () => {
    const { box, onEdit } = edit("After")
    fireEvent.keyDown(box, { key: "Enter", shiftKey: true })
    expect(onEdit).not.toHaveBeenCalled()

    fireEvent.keyDown(box, { key: "Enter" })
    expect(onEdit).toHaveBeenCalledExactlyOnceWith("q1", "After")
    expect(screen.queryByRole("textbox")).toBeNull()
  })

  it.each([
    ["Escape", (box: HTMLElement) => fireEvent.keyDown(box, { key: "Escape" })],
    [
      "Cancel",
      () => fireEvent.click(screen.getByRole("button", { name: "Cancel" })),
    ],
  ])("throws the edit away with %s", (_name, cancel) => {
    const { box, onEdit } = edit("After")
    cancel(box)

    expect(onEdit).not.toHaveBeenCalled()
    expect(screen.getByText("Before")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Edit" }))
    expect(screen.getByDisplayValue("Before")).toBeTruthy()
  })

  it("won't save a blank edit", () => {
    const { box, onEdit } = edit("   ")
    fireEvent.keyDown(box, { key: "Enter" })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))

    expect(onEdit).not.toHaveBeenCalled()
    expect(screen.getByRole("textbox", { name: "Edit message" })).toBeTruthy()
  })

  it("warns that saving replaces later messages only when there are some", () => {
    const warning = "Saving replaces all later messages."
    const { unmount } = show([user("Question"), reply("Answer")])
    fireEvent.click(screen.getByRole("button", { name: "Edit" }))
    expect(screen.getByText(warning)).toBeTruthy()
    unmount()

    show([user("Question")])
    fireEvent.click(screen.getByRole("button", { name: "Edit" }))
    expect(screen.queryByText(warning)).toBeNull()
  })

  it("keeps typed headings and code as plain text", () => {
    show([user("# Not a title\n\nRun `ls` please")])

    expect(screen.queryByRole("heading")).toBeNull()
    expect(screen.getByText("Not a title")).toBeTruthy()
    expect(screen.getByText("Run ls please")).toBeTruthy()
  })

  it("keeps the numbers of a list and the lines of pasted code", () => {
    show([user("1. first\n2. second\n\n```ts\nconst a = 1\nconst b = 2\n```")])

    expect(screen.getByRole("list").tagName).toBe("OL")
    expect(screen.getAllByRole("listitem")).toHaveLength(2)
    expect(screen.getByText(/const a = 1/).textContent).toBe(
      "const a = 1\nconst b = 2\n"
    )
    expect(screen.queryByRole("button", { name: "Copy" })).toBeNull()
  })

  it("shows where a link goes before opening it", async () => {
    show([user("[https://bank.example](https://other.example/login)")])

    fireEvent.click(
      screen.getByRole("button", { name: "https://bank.example" })
    )

    expect(await screen.findByText("https://other.example/login")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Open link" })).toBeTruthy()
  })
})

describe("a reply", () => {
  it("formats markdown and opens links in a new tab", async () => {
    show([
      reply(
        "## Plan\n\nLine one\nLine two\n\n| Day | Stop |\n| --- | --- |\n| 1 | Lisbon |\n\n[guide](https://example.org/guide)"
      ),
    ])

    expect(
      await screen.findByRole("heading", { level: 2, name: "Plan" })
    ).toBeTruthy()
    expect(screen.getByRole("cell", { name: "Lisbon" })).toBeTruthy()
    const link = screen.getByRole<HTMLAnchorElement>("link")
    expect(link.href).toBe("https://example.org/guide")
    expect(link.target).toBe("_blank")
    expect(link.rel).toContain("noopener")
  })

  it.each([
    [
      "its own text",
      "[the *2024* report](https://example.org/a)",
      "the 2024 report",
    ],
    ["the site for a bare address", "https://www.example.org/a", "example.org"],
    [
      "the real site when the text is another address",
      "[https://bank.example](https://example.org/a)",
      "example.org",
    ],
    [
      "the real site when the text is another site's name",
      "[**bank.example**](https://example.org/a)",
      "example.org",
    ],
    [
      "the site for a linked picture",
      "[![logo](https://files.example.org/a.png)](https://example.org/a)",
      "example.org",
    ],
  ])("labels a link with %s", (_, markdown, label) => {
    show([reply(markdown)])

    const link = screen.getByRole("link")
    expect(link.textContent).toBe(label)
    expect(link.getAttribute("href")).toMatch(/example\.org\/a$/)
    expect(screen.queryByAltText("logo")).toBeNull()
  })

  it("copies the whole reply as written", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } })
    vi.useFakeTimers()
    try {
      show([reply("Some **bold** text")])

      await act(async () =>
        fireEvent.click(screen.getByRole("button", { name: "Copy text" }))
      )

      expect(writeText).toHaveBeenCalledExactlyOnceWith("Some **bold** text")
      expect(screen.getByRole("status").textContent).toBe("Copied!")
      act(() => vi.advanceTimersByTime(999))
      expect(screen.getByRole("status").textContent).toBe("Copied!")
      act(() => vi.advanceTimersByTime(1))
      expect(screen.queryByText("Copied!")).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it("says so when copying fails", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("Blocked"))
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } })
    show([reply("Answer")])

    const button = screen.getByRole("button", { name: "Copy text" })
    await act(async () => {
      fireEvent.focus(button)
      fireEvent.click(button)
    })

    expect(mocks.toast).toHaveBeenCalledExactlyOnceWith({
      title: "Couldn't copy the text",
      status: "error",
    })
    expect(screen.queryByText("Copied!")).toBeNull()
  })

  it("names its model and lets only the last one be regenerated", () => {
    const onReload = vi.fn()
    show(
      [user("One"), reply("First"), user("Two", "q2"), reply("Second", "a2")],
      { onReload }
    )

    expect(screen.getAllByText("Model One")).toHaveLength(2)
    fireEvent.click(screen.getByRole("button", { name: "Regenerate" }))
    expect(onReload).toHaveBeenCalledOnce()
  })

  it("offers the same actions from the touch menu", async () => {
    const onDelete = vi.fn()
    show([user("Question")], { onDelete })

    fireEvent.click(screen.getByRole("button", { name: "Message actions" }))
    const menu = within(await screen.findByRole("menu"))

    expect(
      menu.getAllByRole("menuitem").map((item) => item.textContent)
    ).toEqual(["Copy text", "Edit", "Delete"])
    fireEvent.click(menu.getByRole("menuitem", { name: "Delete" }))
    expect(onDelete).toHaveBeenCalledExactlyOnceWith("q1")
  })

  it("holds back its actions until it has finished", () => {
    const messages = [user("Question"), reply("Partial")]
    const { rerender } = show(messages, { status: "streaming" })
    expect(screen.queryByRole("button", { name: "Regenerate" })).toBeNull()
    expect(screen.getAllByRole("button", { name: "Copy text" })).toHaveLength(1)

    rerender(view(messages, { status: "ready" }))
    expect(screen.getByRole("button", { name: "Regenerate" })).toBeTruthy()
    expect(screen.getAllByRole("button", { name: "Copy text" })).toHaveLength(2)
  })
})

it("counts the wait without restarting when the empty reply arrives", async () => {
  vi.useFakeTimers()
  try {
    const { rerender } = show([user("Question")], { status: "submitted" })
    act(() => vi.advanceTimersByTime(2000))
    expect(screen.getByText("2.0s")).toBeTruthy()

    rerender(
      view([user("Question"), reply([{ type: "text", text: "" }])], {
        status: "streaming",
      })
    )
    act(() => vi.advanceTimersByTime(1000))
    expect(screen.getByText("3.0s")).toBeTruthy()
    act(() => vi.advanceTimersByTime(62_500))
    expect(screen.getByText("1m 5.5s")).toBeTruthy()
  } finally {
    vi.useRealTimers()
  }
})

describe("reasoning", () => {
  const parts: Parts = [
    { type: "reasoning", text: "Weighing the options" },
    { type: "text", text: "Answer" },
  ]

  it("is open while the reply streams and closes when it ends", async () => {
    const { rerender } = show([user("Q")], { status: "submitted" })
    rerender(view([user("Q"), reply(parts)], { status: "streaming" }))
    expect(screen.getByText("Weighing the options")).toBeTruthy()

    rerender(view([user("Q"), reply(parts)], { status: "ready" }))
    await waitFor(() =>
      expect(screen.queryByText("Weighing the options")).toBeNull()
    )

    fireEvent.click(screen.getByRole("button", { name: "Reasoning" }))
    expect(await screen.findByText("Weighing the options")).toBeTruthy()
  })

  it("starts closed in a saved chat", () => {
    show([user("Q"), reply(parts)])
    expect(screen.getByRole("button", { name: "Reasoning" })).toBeTruthy()
    expect(screen.queryByText("Weighing the options")).toBeNull()
  })
})

describe("tools", () => {
  it("keeps waiting through hidden calls until a source appears", () => {
    mocks.showToolInvocations = false
    const question = user("Q")
    const { rerender } = show([question], { status: "submitted" })
    const timer = screen.getByRole("timer")
    const stream = (parts: Parts) =>
      rerender(view([question, reply(parts)], { status: "streaming" }))

    stream([search("input-available")])
    expect(screen.getByRole("timer")).toBe(timer)
    expect(screen.queryByText("Searching the web")).toBeNull()
    stream([search("input-available"), failedRead])
    expect(screen.getByRole("timer")).toBe(timer)
    stream([failedRead, search("output-available")])
    expect(screen.queryByRole("timer")).toBeNull()
    expect(screen.getByRole("button", { name: /^Sources/ })).toBeTruthy()
  })

  it("hands off to the answer after a hidden tool fails", () => {
    mocks.showToolInvocations = false
    const question = user("Q")
    const { rerender } = show([question, reply([failedRead])], {
      status: "streaming",
    })
    expect(screen.getByRole("timer")).toBeTruthy()

    rerender(
      view([question, reply([failedRead, { type: "text", text: "Answer" }])], {
        status: "streaming",
      })
    )
    expect(screen.queryByRole("timer")).toBeNull()
    expect(screen.getByText("Answer")).toBeTruthy()
  })

  it("shows image generation progress even when tool activity is hidden", () => {
    mocks.showToolInvocations = false
    show(
      [
        user("Q"),
        reply([
          {
            type: "tool-generateImage",
            toolCallId: "image",
            state: "input-available",
            input: { prompt: "A watercolor" },
          },
        ]),
      ],
      { status: "streaming" }
    )
    expect(screen.queryByRole("timer")).toBeNull()
    expect(
      screen.getByRole("status", { name: "Generating image" })
    ).toBeTruthy()
  })

  it("replaces the timer with a running search when tool activity is visible", () => {
    show([user("Q"), reply([search("input-available")])], {
      status: "streaming",
    })
    expect(screen.queryByRole("timer")).toBeNull()
    expect(
      screen.getByRole("button", { name: /Searching the web/ })
    ).toBeTruthy()
  })

  it("groups several calls, open while running and closed afterwards", async () => {
    const { rerender } = show([user("Q")], { status: "submitted" })
    rerender(
      view([user("Q"), reply([search("input-available"), failedRead])], {
        status: "streaming",
      })
    )
    expect(
      screen.getByRole("button", { name: /Tools executed\s*2/ })
    ).toBeTruthy()
    expect(
      screen.getByRole("button", { name: /Searching the web.*Running/ })
    ).toBeTruthy()

    rerender(
      view([
        user("Q"),
        reply([
          search("output-available"),
          failedRead,
          { type: "text", text: "Answer" },
        ]),
      ])
    )
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /the web/ })).toBeNull()
    )

    fireEvent.click(screen.getByRole("button", { name: /Tools executed/ }))
    expect(
      await screen.findByRole("button", { name: /Searched the web.*Completed/ })
    ).toBeTruthy()
  })

  it("shows what one call was given and returned", async () => {
    show([user("Q"), reply([search("output-available")])])
    expect(screen.queryByRole("button", { name: /Tools executed/ })).toBeNull()

    fireEvent.click(screen.getByRole("button", { name: /Searched the web/ }))

    expect(await screen.findByText("query:")).toBeTruthy()
    expect(screen.getByText("Seven hills")).toBeTruthy()
    expect(
      screen.getByRole("link", { name: "Lisbon guide" }).getAttribute("href")
    ).toBe("https://www.example.org/lisbon")
  })

  it("lists pages that came back without a title or text", async () => {
    const output = [
      { url: "https://example.org/a", title: "First page", snippet: "One" },
      { url: "https://example.org/b", title: null, snippet: null },
    ]
    show([
      user("Q"),
      reply([{ ...search("output-available"), output } as Parts[number]]),
    ])
    fireEvent.click(screen.getByRole("button", { name: /Searched the web/ }))

    expect(await screen.findByRole("link", { name: "First page" })).toBeTruthy()
    expect(
      screen.getByRole("link", { name: "https://example.org/b" })
    ).toBeTruthy()
  })

  it("explains a failed call", async () => {
    show([user("Q"), reply([failedRead])])
    fireEvent.click(screen.getByRole("button", { name: /Error/ }))
    expect(await screen.findByText("The page refused to load")).toBeTruthy()
  })

  it("never says a failed call worked", () => {
    show([user("Q"), reply([failedRead])])
    expect(
      screen.getByRole("button", { name: /Reading a web page.*Error/ })
    ).toBeTruthy()
  })

  it("keeps an opened card open when a second call arrives", async () => {
    const first = [user("Q"), reply([search("output-available")])]
    const { rerender } = show([user("Q")], { status: "submitted" })
    rerender(view(first, { status: "streaming" }))
    fireEvent.click(screen.getByRole("button", { name: /Searched the web/ }))
    const input = await screen.findByText("query:")

    rerender(
      view([user("Q"), reply([search("output-available"), failedRead])], {
        status: "streaming",
      })
    )

    expect(screen.getByRole("button", { name: /Tools executed/ })).toBeTruthy()
    expect(screen.getByText("query:")).toBe(input)
  })

  it("separates cited pages from other results using only links in the finished answer", async () => {
    const parts: Parts = [
      {
        type: "source-url",
        sourceId: "another",
        url: "https://www.example.org/lisbon?year=2020",
        title: "Older guide",
      },
      search("output-available"),
      {
        type: "text",
        text: "See [Lisbon](https://www.example.org/lisbon#history). `[example](https://www.example.org/lisbon?year=2020)`",
      },
    ]
    const { rerender } = show([user("Q"), reply(parts)], {
      status: "streaming",
    })
    fireEvent.click(screen.getByRole("button", { name: /^Sources/ }))
    rerender(view([user("Q"), reply(parts)]))
    const cited = await screen.findByRole("list", { name: "Cited in answer" })
    expect(
      within(cited).getByRole("link", { name: "Lisbon guide" })
    ).toBeTruthy()
    const other = screen.getByRole("list", { name: "Other results" })
    expect(
      within(other).getByRole("link", { name: "Older guide" })
    ).toBeTruthy()
  })

  it("distinguishes separate hash routes in citations", async () => {
    show([
      reply([
        {
          type: "source-url",
          sourceId: "billing",
          url: "https://example.org/docs/#/billing",
          title: "Billing docs",
        },
        {
          type: "source-url",
          sourceId: "general",
          url: "https://example.org/docs/#/general",
          title: "General docs",
        },
        { type: "text", text: "[Billing](https://example.org/docs/#/billing)" },
      ]),
    ])
    fireEvent.click(screen.getByRole("button", { name: /^Sources/ }))
    const cited = await screen.findByRole("list", { name: "Cited in answer" })
    expect(within(cited).getAllByRole("link")).toHaveLength(1)
    expect(within(cited).getByText("Billing docs")).toBeTruthy()
  })

  it("hides the calls but keeps their sources when the setting is off", async () => {
    mocks.showToolInvocations = false
    show([
      user("Q"),
      reply([search("output-available"), { type: "text", text: "Answer" }]),
    ])
    expect(screen.queryByText("Searched the web")).toBeNull()

    expect(screen.queryByText("example.org/lisbon")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: /^Sources/ }))
    expect(await screen.findByText("example.org/lisbon")).toBeTruthy()
    const url = new URL(
      screen.getByRole<HTMLAnchorElement>("link", { name: /Lisbon guide/ }).href
    )
    expect(url.origin + url.pathname).toBe("https://www.example.org/lisbon")
    expect(url.searchParams.has("utm_source")).toBe(true)
  })
})

describe("quoting a reply", () => {
  // jsdom has no layout, so ranges can't be measured.
  Range.prototype.getBoundingClientRect = () => new DOMRect(10, 10, 100, 20)

  function select(element: HTMLElement, length?: number) {
    const range = document.createRange()
    range.selectNodeContents(element)
    if (length !== undefined && element.firstChild)
      range.setEnd(element.firstChild, length)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    fireEvent.mouseUp(element)
  }

  it("quotes the text selected in a reply", () => {
    const onQuote = vi.fn()
    show([user("Question"), reply("Worth asking about")], { onQuote })

    select(screen.getByText("Worth asking about"))
    fireEvent.click(screen.getByRole("button", { name: "Ask follow up" }))

    expect(onQuote).toHaveBeenCalledExactlyOnceWith("Worth asking about", "a1")
    expect(screen.queryByRole("button", { name: "Ask follow up" })).toBeNull()
  })

  it("ignores your own messages and very short selections", () => {
    show([user("Question"), reply("Worth asking about")], { onQuote: vi.fn() })

    select(screen.getByText("Question"))
    expect(screen.queryByRole("button", { name: "Ask follow up" })).toBeNull()

    select(screen.getByText("Worth asking about"), 2)
    expect(screen.queryByRole("button", { name: "Ask follow up" })).toBeNull()
  })
})

it("hands off the wait timer to the first visible output without restarting on later chunks", () => {
  const question = user("Question")
  const { rerender } = show([question], { status: "submitted" })
  const timer = screen.getByRole("timer")
  rerender(view([question, reply("   ")], { status: "streaming" }))
  expect(screen.getByRole("timer")).toBe(timer)
  rerender(view([question, reply("First")], { status: "streaming" }))
  expect(screen.queryByRole("timer")).toBeNull()
  const answer = screen.getByText("First")
  rerender(view([question, reply("First words")], { status: "streaming" }))
  expect(screen.getByText("First words")).toBe(answer)
  expect(screen.queryByRole("timer")).toBeNull()
})

it("keeps earlier messages in place while a new exchange starts and ends", () => {
  const saved = [user("One"), reply("First")]
  const { rerender } = show(saved)
  const first = screen.getByText("First")
  const sent = [...saved, user("Two", "q2")]

  rerender(view(sent, { status: "submitted" }))
  const second = screen.getByText("Two")
  rerender(view([...sent, reply("Second", "a2")]))

  expect(screen.getByText("First")).toBe(first)
  expect(screen.getByText("Two")).toBe(second)
})

it("offers to scroll down only after you scroll up", async () => {
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(2000)
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(500)
  show([user("Question"), reply("Answer")])
  const list = screen.getByRole("log")
  const scrollTo = (top: number) => {
    list.scrollTop = top
    fireEvent.scroll(list)
  }
  scrollTo(1500)
  expect(screen.queryByRole("button", { name: "Scroll to bottom" })).toBeNull()

  scrollTo(400)

  expect(
    await screen.findByRole("button", { name: "Scroll to bottom" })
  ).toBeTruthy()
})

it("links a project chat back to its project, even before any message", () => {
  show([], { projectId: "project-1" })

  const link = screen.getByRole("link", {
    name: /Garden.*New chat.*in project/,
  })
  expect(link.getAttribute("href")).toBe("/p/project-1")
})

it("keeps angle brackets in prose and code in your message", () => {
  show([user("Array<string> and `List<int>`")])
  expect(screen.getByText("Array<string> and List<int>")).toBeTruthy()
})

it("requires a click for external pictures in your message", () => {
  const { container } = show([
    user("![Chart](https://images.example.org/pic.png)"),
  ])
  expect(container.querySelector("img")).toBeNull()
  expect(
    screen.getByRole("link", { name: /images\.example\.org/ })
  ).toBeTruthy()
})

it("keeps a picture's landing page as the only action in your own message", async () => {
  show([
    user(
      "[![Photo](https://images.example.org/a.png)](https://shop.example.org/page)"
    ),
  ])
  expect(screen.queryByRole("link")).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "shop.example.org" }))
  expect(await screen.findByText("https://shop.example.org/page")).toBeTruthy()
})
