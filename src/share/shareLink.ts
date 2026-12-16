/**
 * Time-boxed share / preview links that redeem into an unlock cookie.
 *
 * Share tokens use the same HMAC binding as unlock tokens
 * (`collection` + `id` + `version` + `exp`) but carry `typ:'share'`, so a
 * share token is not accepted as an unlock cookie and vice versa. Redeem sets the unlock cookie;
 * password rotation (version bump) invalidates outstanding share links.
 */
import {
  createPurposeToken,
  readVerifiedUnlockClaims,
  verifyPurposeToken,
} from '../crypto/token.js'
import { assertNonEmptyString } from '../internal/assert.js'

/**
 * Document binding required to mint or verify a share link.
 */
export type ShareLinkClaims = {
  /** Collection slug. */
  collection: string
  /** Document id. */
  id: string
  /** Password version that must still match at redeem time. */
  version: number
}

/**
 * Arguments for {@link createShareLink}.
 */
export type CreateShareLinkArgs = ShareLinkClaims & {
  /** HMAC secret (use runtime `payload.secret`). */
  secret: string
  /** Link lifetime in seconds (1 .. 30 days, see MAX_TOKEN_TTL_SECONDS). */
  ttlSeconds: number
  /**
   * Base redeem URL, e.g. `https://app.example/api/pages/1/share/redeem`.
   * Relative paths are allowed and returned as `pathname?token=…`.
   */
  redeemUrl: string
  /** Optional Unix epoch seconds for deterministic tests. */
  nowSeconds?: number
}

/**
 * Builds a share/preview URL containing a signed `token` query param.
 *
 * @param args - Binding, secret, TTL, and redeem URL.
 * @returns Absolute URL, or `pathname?token=…` for relative redeem URLs.
 */
export function createShareLink(args: CreateShareLinkArgs): string {
  assertNonEmptyString(args.redeemUrl, 'redeemUrl')
  const token = createPurposeToken(
    'share',
    {
      collection: args.collection,
      id: args.id,
      version: args.version,
    },
    args.secret,
    args.ttlSeconds,
    args.nowSeconds,
  )
  const isAbsolute = /^https?:\/\//i.test(args.redeemUrl)
  const url = new URL(
    args.redeemUrl,
    isAbsolute ? undefined : 'http://local.invalid',
  )
  url.searchParams.set('token', token)
  if (isAbsolute) {
    return url.toString()
  }
  return `${url.pathname}${url.search}`
}

/**
 * Verifies a share token for the expected document binding.
 *
 * @param token - Token from the share URL query string.
 * @param secret - HMAC secret (runtime Payload secret).
 * @param expected - Collection, id, and password version.
 * @param nowSeconds - Optional Unix epoch seconds.
 * @returns True when the share token is valid for this document version.
 */
export function verifyShareToken(
  token: string,
  secret: string,
  expected: ShareLinkClaims,
  nowSeconds?: number,
): boolean {
  return verifyPurposeToken('share', token, secret, expected, nowSeconds)
}

/**
 * Verifies a share token and returns its claims (including `exp`), or null.
 *
 * @param token - Token from the share URL query string.
 * @param secret - HMAC secret.
 * @param expected - Collection, id, and password version.
 * @param nowSeconds - Optional Unix epoch seconds.
 * @returns Verified claims or null.
 */
export function readVerifiedShareClaims(
  token: string,
  secret: string,
  expected: ShareLinkClaims,
  nowSeconds?: number,
): { exp: number } | null {
  const claims = readVerifiedUnlockClaims(token, secret, expected, nowSeconds, 'share')
  return claims === null ? null : { exp: claims.exp }
}
