import { beforeAll, describe, expect, it, vi } from "vitest"

beforeAll(() => {
  vi.stubEnv("ENCRYPTION_KEY", Buffer.from("0".repeat(32)).toString("base64"))
})

function changeFirstHexDigit(value: string): string {
  const first = value.startsWith("0") ? "1" : "0"
  return first + value.slice(1)
}

describe("encryptKey and decryptKey", () => {
  let encryptKey: typeof import("@/lib/encryption").encryptKey
  let decryptKey: typeof import("@/lib/encryption").decryptKey

  beforeAll(async () => {
    const encryption = await import("@/lib/encryption")
    encryptKey = encryption.encryptKey
    decryptKey = encryption.decryptKey
  })

  it("round-trip preserves original plaintext", () => {
    const original = "sk-test-api-key-12345"
    const { encrypted, iv } = encryptKey(original)
    const decrypted = decryptKey(encrypted, iv)

    expect(decrypted).toBe(original)
  })

  it("produces different ciphertext for same plaintext due to random IV", () => {
    const plaintext = "same-api-key"
    const result1 = encryptKey(plaintext)
    const result2 = encryptKey(plaintext)

    expect(result1.encrypted).not.toBe(result2.encrypted)
    expect(result1.iv).not.toBe(result2.iv)
  })

  it("returns encrypted data with auth tag separator", () => {
    const { encrypted, iv } = encryptKey("test-key")

    expect(encrypted).toContain(":")
    expect(iv).toMatch(/^[a-f0-9]+$/)
  })

  it("throws on tampered ciphertext", () => {
    const { encrypted, iv } = encryptKey("original-key")
    const [ciphertext, authTag] = encrypted.split(":")
    const tamperedEncrypted = `${changeFirstHexDigit(ciphertext)}:${authTag}`

    expect(() => decryptKey(tamperedEncrypted, iv)).toThrow()
  })

  it("throws on tampered auth tag", () => {
    const { encrypted, iv } = encryptKey("original-key")
    const [ciphertext, authTag] = encrypted.split(":")
    const tamperedEncrypted = `${ciphertext}:${changeFirstHexDigit(authTag)}`

    expect(() => decryptKey(tamperedEncrypted, iv)).toThrow()
  })

  it("throws on wrong IV", () => {
    const { encrypted, iv } = encryptKey("original-key")
    const wrongIv = changeFirstHexDigit(iv)

    expect(() => decryptKey(encrypted, wrongIv)).toThrow()
  })

  it.each([
    ["special characters", "key-with-special-chars!@#$%^&*()_+{}|:<>?"],
    ["unicode and emoji", "key-with-emoji-🔐-and-中文"],
  ])("handles %s in plaintext", (_description, original) => {
    const { encrypted, iv } = encryptKey(original)
    const decrypted = decryptKey(encrypted, iv)

    expect(decrypted).toBe(original)
  })
})
