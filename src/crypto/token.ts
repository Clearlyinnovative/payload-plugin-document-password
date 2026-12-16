/**
 * HMAC-SHA256 signed unlock tokens for document password protection.
 * Cookie values are opaque capability tokens — never the document password.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'
import type { UnlockClaims } from '../contract.js'

/** Expected number of segments in `payload.signature`. */
const TOKEN_PARTS = 2

/** HMAC-SHA256 digest length in bytes. */
const HMAC_SHA256_BYTES = 32

/**
 * Longest lifetime accepted for unlock tokens, share links and the plugin's
 * `tokenExpiration` option: 30 days.
 */
export const MAX_TOKEN_TTL_SECONDS = 2_592_000 as const

/**
 * Purpose claim (`typ`) that separates token domains: an unlock cookie can
 * never be redeemed as a share link and vice versa.
 */
export type TokenPurpose = 'unlock' | 'share'

/** Claims as stored in a token: {@link UnlockClaims} plus the purpose. */
export type PurposeClaims = UnlockClaims & {
  /** Token purpose. Absent on legacy (pre-separation) tokens, which are rejected. */
  typ?: TokenPurpose
}

/**
 * Input required to mint an unlock token (exp is derived from TTL).
 */
export type UnlockTokenInput = {
  /** Collection slug the unlock applies to. */
  collection: string
  /** Document id the unlock applies to. */
  id: string
  /** Password version at unlock time. */
  version: number
}

/**
 * Asserts create-time inputs are usable for a capability token.
 *
 * @param input - Binding claims without expiry.
 * @param secret - HMAC secret.
 * @param ttlSeconds - Positive lifetime in seconds.
 */
function assertCreateInputs(input: UnlockTokenInput, secret: string, ttlSeconds: number): void {
  if (typeof secret !== 'string' || secret.length === 0) {
    throw new Error('createUnlockToken: secret must be a non-empty string')
  }
  if (typeof input.collection !== 'string' || input.collection.length === 0) {
    throw new Error('createUnlockToken: collection must be a non-empty string')
  }
  if (typeof input.id !== 'string' || input.id.length === 0) {
    throw new Error('createUnlockToken: id must be a non-empty string')
  }
  if (!Number.isInteger(input.version) || input.version < 0) {
    throw new Error('createUnlockToken: version must be a non-negative integer')
  }
  if (!Number.isInteger(ttlSeconds) || ttlSeconds <= 0) {
    throw new Error('createUnlockToken: ttlSeconds must be a positive integer')
  }
  if (ttlSeconds > MAX_TOKEN_TTL_SECONDS) {
    throw new Error(
      `createUnlockToken: ttlSeconds must be at most ${String(MAX_TOKEN_TTL_SECONDS)} (30 days)`,
    )
  }
}

/**
 * Encodes a UTF-8 string as base64url (no padding).
 *
 * @param value - Raw string to encode.
 * @returns Base64url string.
 */
function toBase64Url(value: string | Buffer): string {
  const buf = typeof value === 'string' ? Buffer.from(value, 'utf8') : value
  return buf.toString('base64url')
}

/**
 * Decodes a base64url string to a UTF-8 string.
 *
 * @param value - Base64url input.
 * @returns Decoded string, or null if decoding fails.
 */
function fromBase64UrlToString(value: string): string | null {
  try {
    return Buffer.from(value, 'base64url').toString('utf8')
  } catch {
    return null
  }
}

/**
 * Computes HMAC-SHA256 of the payload with the given secret.
 *
 * @param payloadB64 - Base64url payload segment (signed as-is).
 * @param secret - HMAC secret.
 * @returns Raw HMAC digest buffer.
 */
function signPayload(payloadB64: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(payloadB64, 'utf8').digest()
}

/**
 * Timing-safe equality for two buffers of possibly different lengths.
 * Returns false when lengths differ (still compares to reduce short-circuit leaks).
 *
 * @param a - First buffer.
 * @param b - Second buffer.
 * @returns True only when both buffers are equal length and equal content.
 */
function safeEqual(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) {
    // Compare against self-sized buffer so we always call timingSafeEqual.
    return timingSafeEqual(a, a) && false
  }
  return timingSafeEqual(a, b)
}

/**
 * Parses an opaque unlock token into claims after verifying structure.
 * Does not verify the HMAC — callers must do that separately when needed.
 * Invalid or malformed tokens return null (never throw).
 *
 * @param token - Opaque token string.
 * @returns Parsed claims or null.
 */
export function parseUnlockToken(token: string): {
  payloadB64: string
  signatureB64: string
  claims: PurposeClaims
} | null {
  if (typeof token !== 'string' || token.length === 0) {
    return null
  }
  const parts = token.split('.')
  if (parts.length !== TOKEN_PARTS) {
    return null
  }
  const payloadB64 = parts[0]
  const signatureB64 = parts[1]
  if (!payloadB64 || !signatureB64) {
    return null
  }
  const json = fromBase64UrlToString(payloadB64)
  if (json === null) {
    return null
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(json) as unknown
  } catch {
    return null
  }
  if (!isUnlockClaims(parsed)) {
    return null
  }
  return { payloadB64, signatureB64, claims: parsed as PurposeClaims }
}

/**
 * Type guard for UnlockClaims shape and field types.
 *
 * @param value - Unknown parsed JSON.
 * @returns True when value matches UnlockClaims.
 */
function isUnlockClaims(value: unknown): value is UnlockClaims {
  if (value === null || typeof value !== 'object') {
    return false
  }
  const obj = value as Record<string, unknown>
  return (
    typeof obj.collection === 'string' &&
    obj.collection.length > 0 &&
    typeof obj.id === 'string' &&
    obj.id.length > 0 &&
    typeof obj.version === 'number' &&
    Number.isInteger(obj.version) &&
    obj.version >= 0 &&
    typeof obj.exp === 'number' &&
    Number.isFinite(obj.exp) &&
    Number.isInteger(obj.exp)
  )
}

/**
 * Creates an HMAC-SHA256 signed unlock token bound to collection, id, version, and expiry.
 * The returned string is opaque and must never embed the document password.
 *
 * @param input - Collection, document id, and password version.
 * @param secret - HMAC signing secret.
 * @param ttlSeconds - Lifetime in seconds from `nowSeconds`.
 * @param nowSeconds - Optional Unix epoch seconds (defaults to current time).
 * @returns Opaque signed token string (`base64url(payload).base64url(hmac)`).
 */
export function createUnlockToken(
  input: UnlockTokenInput,
  secret: string,
  ttlSeconds: number,
  nowSeconds?: number,
): string {
  return createPurposeToken('unlock', input, secret, ttlSeconds, nowSeconds)
}

/**
 * Creates a signed token for a specific purpose (`unlock` cookie or `share` link).
 * Same binding and TTL rules as {@link createUnlockToken}.
 *
 * @param purpose - Token domain written to the `typ` claim.
 * @param input - Collection, document id, and password version.
 * @param secret - HMAC signing secret.
 * @param ttlSeconds - Lifetime in seconds (1 .. {@link MAX_TOKEN_TTL_SECONDS}).
 * @param nowSeconds - Optional Unix epoch seconds (defaults to current time).
 * @returns Opaque signed token string.
 */
export function createPurposeToken(
  purpose: TokenPurpose,
  input: UnlockTokenInput,
  secret: string,
  ttlSeconds: number,
  nowSeconds?: number,
): string {
  assertCreateInputs(input, secret, ttlSeconds)
  const now = nowSeconds ?? Math.floor(Date.now() / 1000)
  // Fixed key order keeps the signed payload canonical.
  const claims: PurposeClaims = {
    typ: purpose,
    collection: input.collection,
    id: input.id,
    version: input.version,
    exp: now + ttlSeconds,
  }
  const payloadB64 = toBase64Url(JSON.stringify(claims))
  const signatureB64 = toBase64Url(signPayload(payloadB64, secret))
  return `${payloadB64}.${signatureB64}`
}

/**
 * Verifies an unlock token against the secret and expected document binding.
 * Returns false (does not throw) on tamper, expiry, mismatch, or malformation.
 *
 * @param token - Opaque token from the unlock cookie.
 * @param secret - HMAC verification secret.
 * @param expected - Expected collection, id, and password version.
 * @param nowSeconds - Optional Unix epoch seconds (defaults to current time).
 * @returns True only when signature, binding, and expiry are all valid.
 */
export function verifyUnlockToken(
  token: string,
  secret: string,
  expected: UnlockTokenInput,
  nowSeconds?: number,
): boolean {
  return verifyPurposeToken('unlock', token, secret, expected, nowSeconds)
}

/**
 * Verifies a token of a given purpose (signature, binding, expiry, `typ`).
 * Tokens without a `typ` claim (minted before domain separation) are rejected.
 *
 * @param purpose - Required `typ` claim.
 * @param token - Opaque token.
 * @param secret - HMAC verification secret.
 * @param expected - Expected collection, id, and password version.
 * @param nowSeconds - Optional Unix epoch seconds.
 * @returns True only when everything verifies.
 */
export function verifyPurposeToken(
  purpose: TokenPurpose,
  token: string,
  secret: string,
  expected: UnlockTokenInput,
  nowSeconds?: number,
): boolean {
  if (typeof secret !== 'string' || secret.length === 0) {
    return false
  }
  const parsed = parseUnlockToken(token)
  if (parsed === null) {
    return false
  }
  let expectedSig: Buffer
  let actualSig: Buffer
  try {
    expectedSig = signPayload(parsed.payloadB64, secret)
    actualSig = Buffer.from(parsed.signatureB64, 'base64url')
  } catch {
    return false
  }
  // Reject truncated/expanded digests before compare when possible.
  if (actualSig.length !== HMAC_SHA256_BYTES || expectedSig.length !== HMAC_SHA256_BYTES) {
    return false
  }
  // Reject non-canonical base64url (unused trailing bits / stray characters):
  // otherwise several distinct strings decode to the same MAC and tokens are
  // malleable.
  if (actualSig.toString('base64url') !== parsed.signatureB64) {
    return false
  }
  if (!safeEqual(expectedSig, actualSig)) {
    return false
  }
  const { claims } = parsed
  if (claims.typ !== purpose) {
    return false
  }
  if (claims.collection !== expected.collection) {
    return false
  }
  if (claims.id !== expected.id) {
    return false
  }
  if (claims.version !== expected.version) {
    return false
  }
  const now = nowSeconds ?? Math.floor(Date.now() / 1000)
  if (claims.exp <= now) {
    return false
  }
  return true
}

/**
 * Returns verified unlock claims, or null when signature/binding/expiry fails.
 * Use after a successful {@link verifyUnlockToken} / share verify to read `exp`
 * for Set-Cookie Max-Age (remaining TTL).
 *
 * @param token - Opaque unlock / share token.
 * @param secret - HMAC secret.
 * @param expected - Expected collection, id, version.
 * @param nowSeconds - Optional Unix epoch seconds.
 * @param purpose - Required token purpose (default `unlock`).
 * @returns Claims including `exp`, or null.
 */
export function readVerifiedUnlockClaims(
  token: string,
  secret: string,
  expected: UnlockTokenInput,
  nowSeconds?: number,
  purpose: TokenPurpose = 'unlock',
): UnlockClaims | null {
  if (!verifyPurposeToken(purpose, token, secret, expected, nowSeconds)) {
    return null
  }
  const parsed = parseUnlockToken(token)
  return parsed?.claims ?? null
}

/**
 * Remaining lifetime in seconds from token `exp`, capped by `maxTtlSeconds`.
 *
 * @param exp - Unix epoch seconds expiration from claims.
 * @param maxTtlSeconds - Upper bound (e.g. plugin tokenExpiration).
 * @param nowSeconds - Optional clock.
 * @returns Positive Max-Age seconds, or 0 when expired.
 */
export function remainingTtlSeconds(
  exp: number,
  maxTtlSeconds: number,
  nowSeconds?: number,
): number {
  const now = nowSeconds ?? Math.floor(Date.now() / 1000)
  const left = Math.max(0, Math.floor(exp - now))
  const cap =
    Number.isInteger(maxTtlSeconds) && maxTtlSeconds > 0 ? maxTtlSeconds : left
  return Math.min(left, cap)
}

/**
 * Builds a deterministic cookie name scoped to prefix, collection, and document id.
 *
 * @param prefix - Cookie name prefix (e.g. `payload-pp`).
 * @param collection - Collection slug.
 * @param id - Document id.
 * @returns Stable cookie name string that includes prefix, collection, and id.
 */
export function getUnlockCookieName(prefix: string, collection: string, id: string): string {
  if (typeof prefix !== 'string' || prefix.length === 0) {
    throw new TypeError('getUnlockCookieName: prefix must be a non-empty string')
  }
  if (typeof collection !== 'string' || collection.length === 0) {
    throw new TypeError('getUnlockCookieName: collection must be a non-empty string')
  }
  if (typeof id !== 'string' || id.length === 0) {
    throw new TypeError('getUnlockCookieName: id must be a non-empty string')
  }
  // Cookie names should avoid whitespace and separators that break Set-Cookie parsing.
  const safePart = (part: string): string => part.replace(/[^A-Za-z0-9._-]/g, '_')
  return `${safePart(prefix)}.${safePart(collection)}.${safePart(id)}`
}
