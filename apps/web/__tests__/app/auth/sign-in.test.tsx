import "@/__tests__/ui-sdk-setup"
import { EmailSignIn } from "@/app/auth/email-sign-in"
import AuthPage from "@/app/auth/page"
import { PopoverContentAuth } from "@/app/components/chat-input/popover-content-auth"
import { DialogAuth } from "@/app/components/chat/dialog-auth"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { Popover, PopoverTrigger } from "@ui-sdk/react/popover"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const auth = vi.hoisted(() => ({
  signInWithOAuth: vi.fn(),
  signInWithOtp: vi.fn(),
}))
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth }) }))

const googleUrl = "https://accounts.google.test/consent"
const visit = vi.fn()

beforeEach(() => {
  const page = new URL(window.location.href)
  vi.stubGlobal("location", {
    origin: page.origin,
    pathname: page.pathname,
    get href() {
      return page.href
    },
    set href(url: string) {
      visit(url)
    },
    assign: visit,
  })
  vi.spyOn(console, "error").mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  visit.mockReset()
  auth.signInWithOAuth.mockReset()
  auth.signInWithOtp.mockReset()
})

const googleButton = () =>
  screen.findByRole<HTMLButtonElement>("button", {
    name: /Continue with Google/,
  })

describe.each([
  {
    surface: "the sign-in page",
    open: () => {
      render(<AuthPage />)
    },
  },
  {
    surface: "the sign-in dialog",
    open: () => {
      render(<DialogAuth open setOpen={() => {}} />)
    },
  },
  {
    surface: "a locked tool's popover",
    open: () => {
      render(
        <Popover>
          <PopoverTrigger>Locked tool</PopoverTrigger>
          <PopoverContentAuth />
        </Popover>
      )
      fireEvent.click(screen.getByRole("button", { name: "Locked tool" }))
    },
  },
])("$surface", ({ open }) => {
  it("shows that it's connecting, then goes to Google", async () => {
    const started = Promise.withResolvers<unknown>()
    auth.signInWithOAuth.mockReturnValue(started.promise)
    open()
    fireEvent.click(await googleButton())

    const connecting = await screen.findByRole<HTMLButtonElement>("button", {
      name: /Connecting…/,
    })
    expect(connecting.disabled).toBe(true)
    fireEvent.click(connecting)
    expect(auth.signInWithOAuth).toHaveBeenCalledTimes(1)
    expect(visit).not.toHaveBeenCalled()

    started.resolve({
      data: { provider: "google", url: googleUrl },
      error: null,
    })
    await waitFor(() => expect(visit).toHaveBeenCalledWith(googleUrl))
    expect(connecting.disabled).toBe(true)
    expect(connecting.textContent).toBe("Connecting…")
  })

  it("can be used again when the browser's Back button restores it", async () => {
    auth.signInWithOAuth.mockResolvedValue({
      data: { provider: "google", url: googleUrl },
      error: null,
    })
    open()
    fireEvent.click(await googleButton())
    await waitFor(() => expect(visit).toHaveBeenCalledWith(googleUrl))

    fireEvent(window, Object.assign(new Event("pageshow"), { persisted: true }))
    expect((await googleButton()).disabled).toBe(false)
  })

  it("says why sign-in failed and lets the person try again", async () => {
    auth.signInWithOAuth.mockResolvedValueOnce({
      data: { provider: "google", url: null },
      error: new Error("Provider is not enabled"),
    })
    open()
    fireEvent.click(await googleButton())

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Provider is not enabled"
    )
    expect(visit).not.toHaveBeenCalled()
    const retry = await googleButton()
    expect(retry.disabled).toBe(false)

    auth.signInWithOAuth.mockResolvedValueOnce({
      data: { provider: "google", url: googleUrl },
      error: null,
    })
    fireEvent.click(retry)
    await waitFor(() => expect(visit).toHaveBeenCalledWith(googleUrl))
    expect(screen.queryByText("Provider is not enabled")).toBeNull()
  })
})

it("links the sign-in page back to chat and to the policies", () => {
  render(<AuthPage />)
  const back = screen.getByRole("link", { name: "Back to chat" })
  expect(back.getAttribute("href")).toBe("/")
  for (const name of ["Terms of Service", "Privacy Policy"]) {
    const policy = screen.getByRole("link", { name })
    expect(policy.getAttribute("href")).toMatch(/^https:\/\//)
    expect(policy.getAttribute("target")).toBe("_blank")
  }
})

it("names the locked tool's popover by its heading and forgets an error on closing", async () => {
  auth.signInWithOAuth.mockRejectedValue(new Error("Offline"))
  render(
    <Popover>
      <PopoverTrigger>Locked tool</PopoverTrigger>
      <PopoverContentAuth />
    </Popover>
  )
  const tool = screen.getByRole("button", { name: "Locked tool" })
  fireEvent.click(tool)
  const popover = await screen.findByRole("dialog", {
    name: "Sign in to start chatting",
  })
  fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }))
  await screen.findByRole("alert")

  fireEvent.keyDown(popover, { key: "Escape" })
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  fireEvent.click(tool)
  await screen.findByRole("dialog")
  expect(screen.queryByRole("alert")).toBeNull()
})

describe("email sign-in", () => {
  const sendLink = async () => {
    fireEvent.input(screen.getByRole("textbox", { name: "Email" }), {
      target: { value: "dev@example.com" },
    })
    fireEvent.click(
      screen.getByRole("button", { name: "Email me a sign-in link" })
    )
  }

  it.each(["production", "test"])("stays hidden in %s", (environment) => {
    vi.stubEnv("NODE_ENV", environment)
    render(<AuthPage />)

    expect(screen.queryByRole("textbox", { name: "Email" })).toBeNull()
  })

  it("sends a link that returns to this site", async () => {
    auth.signInWithOtp.mockResolvedValue({ error: null })
    render(<EmailSignIn />)
    await sendLink()

    expect((await screen.findByRole("status")).textContent).toContain(
      "Link sent"
    )
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: "dev@example.com",
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    })
  })

  it("shows why a link couldn't be sent and lets you try again", async () => {
    auth.signInWithOtp.mockResolvedValue({
      error: new Error("Email logins are disabled"),
    })
    render(<EmailSignIn />)
    await sendLink()

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Email logins are disabled"
    )
    expect(
      screen.getByRole<HTMLButtonElement>("button", {
        name: "Email me a sign-in link",
      }).disabled
    ).toBe(false)
  })
})
