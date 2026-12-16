/**
 * Pure unlock/lock endpoint logic for document password protection.
 * Handlers are framework-agnostic so tests do not need a live Payload server.
 */
import type { DocumentPasswordPluginOptions } from '../contract.js'
import {
  buildUnlockCookieOptions,
  formatUnlockSetCookieHeader,
  type UnlockCookieOptions,
} from '../cookies/setCookie.js'
import { hashPassword, verifyPassword } from '../crypto/hash.js'
import { createUnlockToken, getUnlockCookieName } from '../crypto/token.js'
import { createMemoryRateLimiter, type MemoryRateLimiter } from '../rateLimit/memory.js'

/** Default unlock cookie name prefix (see contract). */
export const DEFAULT_COOKIE_PREFIX = 'payload-pp' as const

/** Generic auth failure message — do not distinguish missing hash vs wrong password. */
const INVALID_PASSWORD_ERROR = 'Invalid password'

/** Limiter backend failure message. */
const LIMITER_UNAVAILABLE_ERROR = 'Unlock temporarily unavailable'

/** Lazily created hash used to spend the same scrypt cost for docs with no password. */
let dummyHashPromise: Promise<string> | undefined

/**
 * Returns a throwaway scrypt hash (created once per process).
 *
 * @returns Encoded hash of a random value.
 */
function getDummyHash(): Promise<string> {
  dummyHashPromise ??= hashPassword(`dummy-${String(Math.random())}-${String(Date.now())}`)
  return dummyHashPromise
}

/** Rate-limit exceeded message. */
const RATE_LIMITED_ERROR = 'Too many unlock attempts'

/** Cross-origin / missing origin rejection message. */
const ORIGIN_FORBIDDEN_ERROR = 'Forbidden origin'

/**
 * Options for the in-memory unlock attempt rate limiter.
 */
export type RateLimiterOptions = {
  /** Sliding window length in milliseconds. */
  windowMs: number
  /** Maximum allowed attempts per key within the window. */
  maxAttempts: number
}

/**
 * Result of a rate-limiter check.
 */
export type RateLimitCheckResult =
  | { allowed: true }
  | { allowed: false; retryAfterMs: number }

/**
 * Rate limiter API returned by {@link createRateLimiter} / Redis adapter.
 * Supports sync (memory) or async (Redis) check/reset.
 */
export type RateLimiter = {
  /**
   * Records one attempt for `key` and reports whether it is still allowed.
   *
   * @param key - Caller-defined bucket (e.g. IP + collection + id).
   */
  check: (key: string) => RateLimitCheckResult | Promise<RateLimitCheckResult>
  /**
   * Clears attempt history for `key` (e.g. after a successful unlock).
   *
   * @param key - Bucket previously used with {@link RateLimiter.check}.
   */
  reset: (key: string) => void | Promise<void>
}

/**
 * Request-like shape used for Origin / Referer CSRF checks.
 */
export type OriginCheckRequest = {
  /** Web `Headers`, Headers-like, or a plain header map (lower or mixed case keys). */
  headers:
    | Headers
    | { get: (name: string) => string | null }
    | Record<string, string | null | undefined>
}

/**
 * Successful unlock outcome: opaque capability token plus scoped cookie name.
 */
export type UnlockSuccess = {
  ok: true
  /** HMAC-signed unlock token (never the document password). */
  token: string
  /** Cookie name scoped to prefix, collection, and document id. */
  cookieName: string
  /** Secure cookie flags (HttpOnly, SameSite, Secure, Max-Age, Path). */
  cookieOptions: UnlockCookieOptions
  /** Ready-to-send `Set-Cookie` header value. */
  setCookieHeader: string
}

/**
 * Failed unlock outcome with HTTP-style status and generic error text.
 */
export type UnlockFailure = {
  ok: false
  status: 400 | 401 | 403 | 429 | 503
  error: string
  /** Seconds to wait before retrying (429 only; always >= 1). */
  retryAfterSeconds?: number
}

/**
 * Arguments for {@link handleUnlockAttempt}.
 */
export type HandleUnlockAttemptArgs = {
  /** Candidate plaintext password from the client. */
  password: string
  /** Stored encoded hash, or null when unset. */
  storedHash: string | null
  /** Whether password protection is enabled on the document. */
  enabled: boolean
  /** Collection slug. */
  collection: string
  /** Canonical document id (`String(doc.id)` of the loaded document). */
  id: string
  /** Current password version (bound into the unlock token). */
  version: number
  /** HMAC signing secret. */
  secret: string
  /** Unlock token lifetime in seconds. */
  ttlSeconds: number
  /** Rate-limit bucket key. */
  rateKey: string
  /** Shared rate limiter (memory or Redis). */
  rateLimiter: RateLimiter
  /** Result of {@link assertSameOrigin} (or equivalent). */
  originOk: boolean
  /**
   * Cookie name prefix. Defaults to {@link DEFAULT_COOKIE_PREFIX}.
   */
  cookiePrefix?: string
}

/**
 * Arguments for {@link handleLock}.
 */
export type HandleLockArgs = {
  /** Collection slug. */
  collection: string
  /** Document id. */
  id: string
  /** Cookie name prefix. */
  cookiePrefix: string
}

/**
 * Result of {@link handleLock}: clear the scoped unlock cookie.
 */
export type HandleLockResult = {
  /** Cookie name to clear. */
  cookieName: string
  /** Always true — callers should expire/clear the cookie. */
  clear: true
}

/**
 * Options for {@link createUnlockEndpoints} descriptor factory.
 */
export type CreateUnlockEndpointsOptions = DocumentPasswordPluginOptions & {
  /** Origins allowed to call unlock (CSRF). Empty rejects every request (fail closed). */
  trustedOrigins?: string[]
  /** Rate-limit window in ms. Default 60_000. */
  rateLimitWindowMs?: number
  /** Max unlock attempts per key per window. Default 5. */
  rateLimitMaxAttempts?: number
}

/**
 * Payload-oriented endpoint descriptor.
 * Prefer {@link createPayloadUnlockEndpoints} for live handlers with Set-Cookie.
 */
export type UnlockEndpointDescriptor = {
  /** Relative path under the collection (e.g. `/:id/unlock`). */
  path: string
  /** HTTP method. */
  method: 'post'
  /**
   * Wiring notes for hosts that build their own handlers around the pure helpers.
   */
  handlerNotes: string
  /**
   * Optional live handler when created via the Payload adapter.
   * Present on endpoints injected by {@link documentPasswordPlugin}.
   */
  handler?: (req: unknown) => Promise<Response>
}

/**
 * Creates an in-memory sliding-window rate limiter.
 * Prefer {@link createRedisRateLimiter} for multi-instance / serverless.
 *
 * @param options - Window size and max attempts per key.
 * @returns Limiter with {@link RateLimiter.check} and {@link RateLimiter.reset}.
 */
export function createRateLimiter(options: RateLimiterOptions): MemoryRateLimiter {
  return createMemoryRateLimiter(options)
}

/**
 * Reads a header value from Web Headers or a plain record (case-insensitive).
 *
 * @param headers - Request headers.
 * @param name - Header name (e.g. `origin`).
 * @returns Header value or null when absent.
 */
function getHeader(
  headers: OriginCheckRequest['headers'],
  name: string,
): string | null {
  const lower = name.toLowerCase()
  if (typeof (headers as Headers).get === 'function') {
    const value = (headers as Headers).get(name) ?? (headers as Headers).get(lower)
    return value === null || value === undefined || value === '' ? null : value
  }
  const record = headers as Record<string, string | null | undefined>
  for (const [key, value] of Object.entries(record)) {
    if (key.toLowerCase() === lower) {
      if (value === null || value === undefined || value === '') {
        return null
      }
      return value
    }
  }
  return null
}

/**
 * Extracts an HTTP origin (`scheme://host[:port]`) from an Origin or Referer value.
 *
 * @param value - Raw Origin header or Referer URL.
 * @returns Normalized origin string, or null if unparseable.
 */
function extractOrigin(value: string): string | null {
  try {
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null
    }
    return url.origin
  } catch {
    return null
  }
}

/**
 * Requires Origin or Referer to match a trusted origin list (CSRF defense).
 * When `trustedOrigins` is non-empty, a missing Origin and Referer is rejected.
 * When `trustedOrigins` is empty, returns true (caller opted out of the check).
 *
 * @param request - Request-like object with headers.
 * @param trustedOrigins - Allowed absolute origins (e.g. `https://app.example.com`).
 * @returns True when the request origin is trusted (or the list is empty).
 * @deprecated Internal helper kept exported for 0.1.x compatibility; it will
 *   be removed from the public entry in 0.2. Note it returns `true` for an
 *   empty list — the plugin's endpoints fail closed on an empty list
 *   themselves, so do not use this helper as a CSRF check on its own.
 */
export function assertSameOrigin(
  request: OriginCheckRequest,
  trustedOrigins: string[],
): boolean {
  if (trustedOrigins.length === 0) {
    return true
  }

  const trusted = new Set(
    trustedOrigins
      .map((o) => extractOrigin(o) ?? o.replace(/\/$/, ''))
      .filter((o) => o.length > 0),
  )

  const originHeader = getHeader(request.headers, 'origin')
  if (originHeader !== null) {
    const origin = extractOrigin(originHeader)
    return origin !== null && trusted.has(origin)
  }

  const refererHeader = getHeader(request.headers, 'referer')
  if (refererHeader !== null) {
    const origin = extractOrigin(refererHeader)
    return origin !== null && trusted.has(origin)
  }

  // Missing both when a trusted list is configured → reject.
  return false
}

/**
 * Pure unlock attempt: origin, rate limit, verify password, mint capability token.
 *
 * @param args - Unlock inputs including rate limiter and origin check result.
 * @returns Success with token + cookie name, or a failed status + generic error.
 */
export async function handleUnlockAttempt(
  args: HandleUnlockAttemptArgs,
): Promise<UnlockSuccess | UnlockFailure> {
  const {
    password,
    storedHash,
    enabled,
    collection,
    id,
    version,
    secret,
    ttlSeconds,
    rateKey,
    rateLimiter,
    originOk,
    cookiePrefix = DEFAULT_COOKIE_PREFIX,
  } = args

  if (!originOk) {
    return { ok: false, status: 403, error: ORIGIN_FORBIDDEN_ERROR }
  }

  let limit: RateLimitCheckResult
  try {
    limit = await rateLimiter.check(rateKey)
  } catch {
    // Backend failure (e.g. Redis down): fail closed, never a 500.
    return { ok: false, status: 503, error: LIMITER_UNAVAILABLE_ERROR }
  }
  if (!limit.allowed) {
    const retryAfterSeconds = Math.max(1, Math.ceil(limit.retryAfterMs / 1000))
    return { ok: false, status: 429, error: RATE_LIMITED_ERROR, retryAfterSeconds }
  }

  // Disabled protection and a missing hash answer exactly like a wrong
  // password (same status, body, and scrypt cost): no oracle for which docs
  // are protected.
  const hasHash = enabled && storedHash !== null && storedHash.length > 0
  const matched = await verifyPassword(
    password,
    hasHash ? storedHash : await getDummyHash(),
  )
  if (!hasHash || !matched) {
    // Attempt already recorded by rateLimiter.check above.
    return { ok: false, status: 401, error: INVALID_PASSWORD_ERROR }
  }

  try {
    await rateLimiter.reset(rateKey)
  } catch {
    // A failed reset must not turn a correct password into an error.
  }

  const token = createUnlockToken({ collection, id, version }, secret, ttlSeconds)
  const cookieName = getUnlockCookieName(cookiePrefix, collection, id)
  const cookieOptions = buildUnlockCookieOptions({ ttlSeconds })
  const setCookieHeader = formatUnlockSetCookieHeader(cookieName, token, cookieOptions)

  return { ok: true, token, cookieName, cookieOptions, setCookieHeader }
}

/**
 * Pure lock helper: returns the scoped cookie name that callers should clear.
 *
 * @param args - Collection, document id, and cookie prefix.
 * @returns Cookie name with `clear: true`.
 */
export function handleLock(args: HandleLockArgs): HandleLockResult {
  const { collection, id, cookiePrefix } = args
  return {
    cookieName: getUnlockCookieName(cookiePrefix, collection, id),
    clear: true,
  }
}

/**
 * Builds Payload-oriented unlock/lock endpoint descriptors.
 * Handlers are not bound here — wire thin wrappers that call the pure functions.
 *
 * @param options - Plugin options plus optional CSRF / rate-limit settings.
 * @returns Descriptor objects with path, method, and handler wiring notes.
 */
export function createUnlockEndpoints(
  options: CreateUnlockEndpointsOptions,
): UnlockEndpointDescriptor[] {
  const cookiePrefix = options.cookiePrefix ?? DEFAULT_COOKIE_PREFIX
  const ttlSeconds = options.tokenExpiration ?? 7200
  const trustedOrigins = options.trustedOrigins ?? []
  const rateLimitWindowMs = options.rateLimitWindowMs ?? 60_000
  const rateLimitMaxAttempts = options.rateLimitMaxAttempts ?? 5
  const collections = options.collections.join(', ')

  return [
    {
      path: '/:id/unlock',
      method: 'post',
      handlerNotes: [
        'POST unlock for opted-in collections:',
        collections,
        `cookiePrefix=${cookiePrefix}`,
        `ttlSeconds=${String(ttlSeconds)}`,
        `trustedOrigins=${JSON.stringify(trustedOrigins)}`,
        `rateLimitWindowMs=${String(rateLimitWindowMs)}`,
        `rateLimitMaxAttempts=${String(rateLimitMaxAttempts)}`,
        'Wire: assertSameOrigin → handleUnlockAttempt → Set-Cookie with token.',
      ].join(' '),
    },
    {
      path: '/:id/lock',
      method: 'post',
      handlerNotes: [
        'POST lock for opted-in collections:',
        collections,
        `cookiePrefix=${cookiePrefix}`,
        'Wire: handleLock → clear scoped unlock cookie.',
      ].join(' '),
    },
  ]
}
