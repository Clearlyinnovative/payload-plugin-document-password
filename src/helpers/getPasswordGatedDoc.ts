/**
 * Applies the afterRead password gate to an already-loaded document.
 *
 * Prefer {@link findPasswordGatedByID} when you control the Local API call.
 * Use this helper when the document was loaded elsewhere (custom endpoint,
 * cached payload, etc.) and must still be gated before returning to a visitor.
 */
import { gateDocumentTree, type WhitelistUsersArgs } from '../hooks/afterReadGate.js'
import { resolveGatePolicy } from './resolveGate.js'
import { assertNonEmptyString, assertPlainObject } from '../internal/assert.js'

/**
 * Arguments for {@link getPasswordGatedDoc}.
 */
export type GetPasswordGatedDocArgs = {
  /** Document already loaded (e.g. via Payload Local API `findByID`). */
  doc: Record<string, unknown> & { id: string | number }
  /** Collection slug. */
  collection: string
  /**
   * HMAC secret used to verify unlock tokens.
   * Pass runtime `payload.secret` (Payload may transform `config.secret`).
   */
  secret: string
  /**
   * Cookie header string from the incoming request (`Cookie` header value).
   * Named `cookies` for host ergonomics; forwarded as `cookieHeader` to the gate.
   */
  cookies?: string
  /** Cookie name prefix. Defaults to `payload-pp`. */
  cookiePrefix?: string
  /** Optional user for whitelist evaluation. */
  user?: unknown
  /** Whitelist predicate (sync). Defaults to the plugin-configured one when `payload` is given, else {@link defaultWhitelistUsers}. */
  whitelistUsers?: (args: WhitelistUsersArgs) => boolean
  /**
   * Optional Payload instance. When given and the plugin is installed, the
   * configured `cookiePrefix`, `whitelistUsers` (sync only; async fails closed)
   * and `encryptFields` (decrypted on full returns) apply unless passed here.
   */
  payload?: unknown
  /** Fields to decrypt on full returns. Defaults to the plugin-configured `encryptFields`. */
  encryptFields?: string[]
}

/**
 * Applies the same afterRead password gate used for HTTP reads.
 *
 * **Security:** Payload Local API defaults to `overrideAccess: true`. Do not
 * treat a Local API load as public-trusted. This helper does not auto-bypass
 * for Local API — pass request cookies and/or a whitelisted user explicitly.
 *
 * @param args - Loaded doc, collection, secret, optional cookies/user.
 * @returns Full sanitized doc, or `{ id, passwordProtected: true }` stub.
 */
export function getPasswordGatedDoc(args: GetPasswordGatedDocArgs): Record<string, unknown> {
  assertPlainObject(args, 'getPasswordGatedDoc args')
  assertPlainObject(args.doc, 'doc')
  assertNonEmptyString(args.collection, 'collection')
  if (typeof args.secret !== 'string') {
    throw new TypeError('secret must be a string')
  }

  const { doc, collection, secret, cookies, user, payload } = args
  const policy = resolveGatePolicy(payload, args)
  const whitelist = policy.whitelistUsers

  return gateDocumentTree({
    doc,
    collection,
    secret,
    cookieHeader: cookies ?? null,
    cookiePrefix: policy.cookiePrefix,
    user,
    // A Promise result is not `true`: fail closed for sync use.
    whitelistUsers: (a) => (whitelist(a) as unknown) === true,
    ...(policy.encryptFields.length > 0 ? { encryptFields: policy.encryptFields } : {}),
  })
}
