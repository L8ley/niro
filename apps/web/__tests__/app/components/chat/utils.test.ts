import { addUTM } from "@/app/components/chat/utils"
import { formatUrl, getFavicon, getSiteName } from "@/lib/site-address"
import { describe, expect, it } from "vitest"

describe("addUTM", () => {
  it("adds UTM parameters to http/https URLs", () => {
    expect(addUTM("https://example.com/page")).toContain("utm_source=")
    expect(addUTM("http://example.com")).toContain("utm_source=")
  })

  it("preserves existing query parameters", () => {
    const result = addUTM("https://example.com?foo=bar")
    expect(result).toContain("foo=bar")
    expect(result).toContain("utm_source=")
  })

  it("returns original URL for invalid or non-http URLs", () => {
    expect(addUTM("not-a-url")).toBe("not-a-url")
    expect(addUTM("")).toBe("")
    expect(addUTM("ftp://example.com")).toBe("ftp://example.com")
    expect(addUTM("mailto:test@example.com")).toBe("mailto:test@example.com")
  })
})

describe("getFavicon", () => {
  it("returns Google favicon service URL for valid URLs", () => {
    expect(getFavicon("https://example.com/page")).toBe(
      "https://www.google.com/s2/favicons?domain=example.com&sz=32"
    )
    expect(getFavicon("https://sub.example.com/path")).toContain(
      "domain=sub.example.com"
    )
  })

  it("returns null for invalid inputs", () => {
    expect(getFavicon(null)).toBeNull()
    expect(getFavicon("not-a-url")).toBeNull()
    expect(getFavicon("ftp://example.com")).toBeNull()
  })
})

describe("formatUrl", () => {
  it("removes protocol, www prefix, and trailing slash", () => {
    expect(formatUrl("https://www.example.com/")).toBe("example.com")
    expect(formatUrl("http://example.com")).toBe("example.com")
  })

  it("preserves path", () => {
    expect(formatUrl("https://example.com/path/to/page")).toBe(
      "example.com/path/to/page"
    )
  })

  it("handles edge cases", () => {
    expect(formatUrl("example.com")).toBe("example.com")
    expect(formatUrl("")).toBe("")
  })
})

describe("getSiteName", () => {
  it("extracts hostname without www", () => {
    expect(getSiteName("https://www.example.com")).toBe("example.com")
    expect(getSiteName("https://blog.example.com")).toBe("blog.example.com")
  })

  it("excludes port from hostname", () => {
    expect(getSiteName("https://example.com:8080/page")).toBe("example.com")
  })

  it("returns original string for invalid URLs", () => {
    expect(getSiteName("not-a-url")).toBe("not-a-url")
  })
})
