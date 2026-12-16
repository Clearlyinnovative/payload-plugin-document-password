/**
 * Secure Set-Cookie helpers for unlock capability tokens.
 * Cookie value is the signed token — never the document password.
 */
import { assertFiniteNumber, assertNonEmptyString } from '../internal/assert.js'

/**
 * Options for the unlock capability cookie.
 */
export type UnlockCookieOptions = {
  /** Cookie max-age in seconds. */
  maxAge: number
  /** HttpOnly — required so JS cannot read the unlock token. */
  httpOnly: true
  /** Secure in production (HTTPS). */
  secure: boolean
  /** SameSite policy. Prefer Lax; use Strict for same-site-only apps. */
  sameSite: 'Strict' | 'Lax' | 'None'
  /** Cookie path. */
  path: string
  /** Optional Domain attribute. */
  domain?: string
}

/**
 * Arguments for {@link buildUnlockCookieOptions}.
 */
export type BuildUnlockCookieOptionsArgs = {
  /** Token TTL in seconds (maps to Max-Age). */
  ttlSeconds: number
  /**
   * When true, sets Secure. Defaults to true when NODE_ENV is production,
   * otherwise false (so localhost HTTP works).
   */
  secure?: boolean
  /** SameSite attribute. Defaults to Lax. */
  sameSite?: 'Strict' | 'Lax' | 'None'
  /** Path attribute. Defaults to `/`. */
  path?: string
  /** Optional Domain. */
  domain?: string
}

/**
 * Builds rock-solid default cookie flags for an unlock token.
 * Always HttpOnly. Secure defaults on in production. SameSite defaults to Lax.
 * SameSite=None requires Secure=true (enforced here).
 *
 * @param args - TTL and optional flag overrides.
 * @returns Cookie options suitable for Set-Cookie.
 */
export function buildUnlockCookieOptions(
  args: BuildUnlockCookieOptionsArgs,
): UnlockCookieOptions {
  assertFiniteNumber(args.ttlSeconds, 'ttlSeconds', { integer: true, nonNegative: true })
  if (args.sameSite !== undefined) {
    const allowed = ['Strict', 'Lax', 'None'] as const
    if (!allowed.includes(args.sameSite)) {
      throw new TypeError('sameSite must be Strict, Lax, or None')
    }
  }
  const isProd = process.env['NODE_ENV'] === 'production'
  let secure = args.secure ?? isProd
  const sameSite = args.sameSite ?? 'Lax'
  if (sameSite === 'None' && !secure) {
    secure = true
  }
  const options: UnlockCookieOptions = {
    maxAge: args.ttlSeconds,
    httpOnly: true,
    secure,
    sameSite,
    path: args.path ?? '/',
  }
  if (args.domain !== undefined) {
    options.domain = args.domain
  }
  return options
}

/**
 * Serializes a Set-Cookie header for the unlock token.
 *
 * @param name - Cookie name from getUnlockCookieName.
 * @param token - Signed unlock token (not the password).
 * @param options - Flags from {@link buildUnlockCookieOptions}.
 * @returns Full Set-Cookie header value.
 */
export function formatUnlockSetCookieHeader(
  name: string,
  token: string,
  options: UnlockCookieOptions,
): string {
  assertNonEmptyString(name, 'name')
  if (typeof token !== 'string') {
    throw new TypeError('token must be a string')
  }
  if (options === null || typeof options !== 'object') {
    throw new TypeError('options must be an object')
  }
  const parts = [
    `${encodeURIComponent(name)}=${encodeURIComponent(token)}`,
    `Max-Age=${String(options.maxAge)}`,
    `Path=${options.path}`,
    'HttpOnly',
    `SameSite=${options.sameSite}`,
  ]
  if (options.secure) {
    parts.push('Secure')
  }
  if (options.domain !== undefined && options.domain.length > 0) {
    parts.push(`Domain=${options.domain}`)
  }
  return parts.join('; ')
}

/**
 * Builds a Set-Cookie header that clears the unlock cookie.
 * `options` is optional; omitted fields use the same defaults as
 * {@link buildUnlockCookieOptions} (Path `/`, SameSite Lax, Secure in production).
 *
 * @param name - Cookie name to clear.
 * @param options - Path/domain/sameSite/secure; should match the set cookie.
 * @returns Set-Cookie header with Max-Age=0.
 */
export function formatClearUnlockSetCookieHeader(
  name: string,
  options: Partial<Pick<UnlockCookieOptions, 'path' | 'sameSite' | 'secure'>> & {
    domain?: string | undefined
  } = {},
): string {
  const defaults = buildUnlockCookieOptions({
    ttlSeconds: 0,
    ...(options.secure !== undefined ? { secure: options.secure } : {}),
    ...(options.sameSite !== undefined ? { sameSite: options.sameSite } : {}),
    ...(options.path !== undefined ? { path: options.path } : {}),
    ...(options.domain !== undefined ? { domain: options.domain } : {}),
  })
  return formatUnlockSetCookieHeader(name, '', defaults)
}
