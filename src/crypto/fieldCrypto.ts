/**
 * Optional AES-256-GCM encryption for selected document fields at rest.
 *
 * When `encryptFields` is configured on the plugin, locked documents store
 * ciphertext (`enc-v1$…`). Unlocked / whitelisted reads decrypt those fields.
 * Stubs never expose plaintext or ciphertext of gated content fields.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { assertNonEmptyString, assertPlainObject } from '../internal/assert.js'

/** Versioned ciphertext prefix written to the database. */
export const FIELD_CRYPTO_PREFIX = 'enc-v1$' as const

/**
 * Derives a 32-byte AES key from the Payload secret.
 *
 * @param secret - Payload / plugin secret.
 * @returns 32-byte key buffer.
 */
function deriveKey(secret: string): Buffer {
  return createHash('sha256').update(`payload-pp-fields:${secret}`, 'utf8').digest()
}

/**
 * True when a string looks like ciphertext from {@link encryptFieldValue}.
 *
 * @param value - Candidate string.
 * @returns Whether the value uses this module's encoding.
 */
export function isEncryptedFieldValue(value: string): boolean {
  return typeof value === 'string' && value.startsWith(FIELD_CRYPTO_PREFIX)
}

/**
 * Encrypts a UTF-8 string for at-rest storage.
 *
 * @param plaintext - Field value to encrypt.
 * @param secret - Key material (Payload secret).
 * @returns Versioned ciphertext string.
 */
export function encryptFieldValue(plaintext: string, secret: string): string {
  assertNonEmptyString(secret, 'secret')
  if (typeof plaintext !== 'string') {
    throw new TypeError('plaintext must be a string')
  }
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', deriveKey(secret), iv)
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ])
  const tag = cipher.getAuthTag()
  return `${FIELD_CRYPTO_PREFIX}${iv.toString('base64url')}$${tag.toString('base64url')}$${encrypted.toString('base64url')}`
}

/**
 * Decrypts a value produced by {@link encryptFieldValue}.
 *
 * @param ciphertext - Versioned ciphertext.
 * @param secret - Key material used at encrypt time.
 * @returns Plaintext, or `null` when malformed / wrong key.
 */
export function decryptFieldValue(
  ciphertext: string,
  secret: string,
): string | null {
  if (typeof ciphertext !== 'string' || typeof secret !== 'string' || secret.length === 0) {
    return null
  }
  if (!isEncryptedFieldValue(ciphertext)) {
    return null
  }
  const parts = ciphertext.slice(FIELD_CRYPTO_PREFIX.length).split('$')
  if (parts.length !== 3) {
    return null
  }
  const [ivB64, tagB64, dataB64] = parts
  if (
    typeof ivB64 !== 'string' ||
    typeof tagB64 !== 'string' ||
    typeof dataB64 !== 'string'
  ) {
    return null
  }
  try {
    const iv = Buffer.from(ivB64, 'base64url')
    const tag = Buffer.from(tagB64, 'base64url')
    const data = Buffer.from(dataB64, 'base64url')
    const decipher = createDecipheriv('aes-256-gcm', deriveKey(secret), iv)
    decipher.setAuthTag(tag)
    const plain = Buffer.concat([decipher.update(data), decipher.final()])
    return plain.toString('utf8')
  } catch {
    return null
  }
}

/**
 * Encrypts configured top-level string fields on a document (shallow clone).
 * Skips values that are already encrypted.
 *
 * @param doc - Document data.
 * @param fields - Top-level field names to encrypt.
 * @param secret - Key material.
 * @returns Shallow-cloned doc with encrypted fields.
 */
export function encryptDocumentFields(
  doc: Record<string, unknown>,
  fields: string[],
  secret: string,
): Record<string, unknown> {
  assertPlainObject(doc, 'doc')
  assertNonEmptyString(secret, 'secret')
  if (!Array.isArray(fields)) {
    throw new TypeError('fields must be an array of strings')
  }
  const out: Record<string, unknown> = { ...doc }
  for (const field of fields) {
    if (typeof field !== 'string' || field.length === 0) {
      continue
    }
    const value = out[field]
    if (typeof value === 'string' && value.length > 0 && !isEncryptedFieldValue(value)) {
      out[field] = encryptFieldValue(value, secret)
    }
  }
  return out
}

/**
 * Decrypts configured top-level string fields on a document (shallow clone).
 *
 * @param doc - Document data.
 * @param fields - Top-level field names to decrypt.
 * @param secret - Key material.
 * @returns Shallow-cloned doc with decrypted fields when possible.
 */
export function decryptDocumentFields(
  doc: Record<string, unknown>,
  fields: string[],
  secret: string,
): Record<string, unknown> {
  assertPlainObject(doc, 'doc')
  if (typeof secret !== 'string' || secret.length === 0) {
    return { ...doc }
  }
  if (!Array.isArray(fields)) {
    throw new TypeError('fields must be an array of strings')
  }
  const out: Record<string, unknown> = { ...doc }
  for (const field of fields) {
    if (typeof field !== 'string' || field.length === 0) {
      continue
    }
    const value = out[field]
    if (typeof value === 'string' && isEncryptedFieldValue(value)) {
      const plain = decryptFieldValue(value, secret)
      if (plain !== null) {
        out[field] = plain
      }
    }
  }
  return out
}
