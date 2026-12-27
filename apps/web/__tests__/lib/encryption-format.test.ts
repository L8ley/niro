// @vitest-environment node

import { webcrypto } from "node:crypto"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

// Bytes 0 to 31. Keys people have already saved must stay readable, so these
// rows were made once with the original code and must never be regenerated.
const TEST_KEY = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8="
const storedRows = [
  {
    plaintext: "sk-or-v1-niro-stored-key-example",
    encrypted:
      "cc3612549ca5b1f51a6d0611369ed12a1f337ddd9bca4a7993202ba7e15603f6:5f0dc0e7298a2c7b8d28d85b54f0f574",
    iv: "cc760262a15e9a14e4ed9bad94138df6",
  },
  {
    plaintext: "clé-🔐-中文",
    encrypted:
      "6216346d646be0543f35d0285f62dfd2:6c143099cc3a2582010a176e4792749a",
    iv: "afa6dd3515440a429eab018572c7244e",
  },
]

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv("ENCRYPTION_KEY", TEST_KEY)
})

afterEach(() => vi.unstubAllEnvs())

it.each(storedRows)(
  "still reads the stored key $plaintext",
  async ({ plaintext, encrypted, iv }) => {
    const { decryptKey } = await import("@/lib/encryption")

    expect(decryptKey(encrypted, iv)).toBe(plaintext)
  }
)

it("writes AES-256-GCM rows that an earlier release can read", async () => {
  const { encryptKey } = await import("@/lib/encryption")
  const { encrypted, iv } = encryptKey("sk-or-v1-new-key")

  expect(iv).toMatch(/^[0-9a-f]{32}$/)
  expect(encrypted).toMatch(/^[0-9a-f]+:[0-9a-f]{32}$/)

  const key = await webcrypto.subtle.importKey(
    "raw",
    Buffer.from(TEST_KEY, "base64"),
    "AES-GCM",
    false,
    ["decrypt"]
  )
  const plaintext = await webcrypto.subtle.decrypt(
    { name: "AES-GCM", iv: Buffer.from(iv, "hex"), tagLength: 128 },
    key,
    Buffer.from(encrypted.replace(":", ""), "hex")
  )
  expect(new TextDecoder().decode(plaintext)).toBe("sk-or-v1-new-key")
})

it("can't read a key saved under a different encryption key", async () => {
  vi.stubEnv("ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"))
  const { decryptKey } = await import("@/lib/encryption")
  const [{ encrypted, iv }] = storedRows

  expect(() => decryptKey(encrypted, iv)).toThrow()
})

it.each([
  ["shortened to 4 bytes", (tag: string) => tag.slice(0, 8)],
  ["shortened to 15 bytes", (tag: string) => tag.slice(0, 30)],
  ["empty", () => ""],
])("rejects a saved key whose tag is %s", async (_name, changeTag) => {
  const { decryptKey } = await import("@/lib/encryption")
  const [{ encrypted, iv }] = storedRows
  const [ciphertext, tag] = encrypted.split(":")

  expect(() => decryptKey(`${ciphertext}:${changeTag(tag)}`, iv)).toThrow()
})

it("rejects a saved key without a tag", async () => {
  const { decryptKey } = await import("@/lib/encryption")
  const [{ encrypted, iv }] = storedRows

  expect(() => decryptKey(encrypted.split(":")[0], iv)).toThrow()
})

it.each([
  ["missing", ""],
  ["too short", Buffer.alloc(16).toString("base64")],
  ["too long", Buffer.alloc(33).toString("base64")],
])("refuses to encrypt when the encryption key is %s", async (_name, key) => {
  vi.stubEnv("ENCRYPTION_KEY", key)

  await expect(
    import("@/lib/encryption").then(({ encryptKey }) => encryptKey("sk-key"))
  ).rejects.toThrow("ENCRYPTION_KEY")
})
