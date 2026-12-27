import "server-only"

export function decodeProjectFileBytes(
  content: string
): Uint8Array<ArrayBuffer> {
  const hex = content.slice(2)
  if (
    !content.startsWith("\\x") ||
    hex.length % 2 !== 0 ||
    /[^\da-f]/i.test(hex)
  ) {
    throw new Error("Project file content is not valid PostgreSQL hex bytea")
  }

  return Buffer.from(hex, "hex")
}
