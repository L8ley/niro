import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

const ALGORITHM = "aes-256-gcm"
const SECRET_BYTES = 32
const IV_BYTES = 16
const AUTH_TAG_BYTES = 16

const secret = Buffer.from(process.env.ENCRYPTION_KEY ?? "", "base64")
if (secret.length !== SECRET_BYTES) {
  throw new Error(
    `ENCRYPTION_KEY must be ${SECRET_BYTES} bytes in base64. Create one with: openssl rand -base64 ${SECRET_BYTES}`
  )
}

// Saved rows hold "<ciphertext>:<tag>" and the IV, all in hex. Changing the
// format makes every key people have saved unreadable.
export function encryptKey(plaintext: string): {
  encrypted: string
  iv: string
} {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv(ALGORITHM, secret, iv, {
    authTagLength: AUTH_TAG_BYTES,
  })
  const ciphertext =
    cipher.update(plaintext, "utf8", "hex") + cipher.final("hex")
  const authTag = cipher.getAuthTag().toString("hex")

  return { encrypted: `${ciphertext}:${authTag}`, iv: iv.toString("hex") }
}

export function decryptKey(encrypted: string, iv: string): string {
  const [ciphertext, authTag = ""] = encrypted.split(":")
  // Without authTagLength, Node accepts tags cut down to 4 bytes.
  const decipher = createDecipheriv(ALGORITHM, secret, Buffer.from(iv, "hex"), {
    authTagLength: AUTH_TAG_BYTES,
  })
  decipher.setAuthTag(Buffer.from(authTag, "hex"))

  return decipher.update(ciphertext, "hex", "utf8") + decipher.final("utf8")
}
