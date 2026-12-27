export function decodeTextAttachment(
  bytes: Uint8Array,
  mime: string
): string | undefined {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
    if (/(?![\t\n\r\f])\p{Cc}/u.test(text)) return
    if (mime === "application/json") JSON.parse(text)
    return text
  } catch {
    return undefined
  }
}
