/**
 * Pure afterRead gating for password-protected documents.
 * No Payload server required — operates on already-loaded document shapes.
 */
import type { PasswordProtectedStub } from '../contract.js'
import { decryptDocumentFields } from '../crypto/fieldCrypto.js'
import { getUnlockCookieName, verifyUnlockToken } from '../crypto/token.js'
import { assertNonEmptyString, assertPlainObject } from '../internal/assert.js'
import type { StubField } from '../internal/resolvedOptions.js'
import {
  isPrivilegedUnlockUser,
  type WhitelistUsersArgs,
} from './whitelist.js'

export type { WhitelistUsersArgs }

/** Default unlock cookie name prefix (matches plugin contract). */
export const DEFAULT_COOKIE_PREFIX = 'payload-pp' as const

/**
 * Default whitelist for locked reads — delegates to {@link isPrivilegedUnlockUser}.
 * Intentionally stricter than `Boolean(user)`.
 *
 * @param args - User and document under consideration.
 * @returns True only for users with explicit update/admin capability.
 */
export function defaultWhitelistUsers(args: WhitelistUsersArgs): boolean {
  return isPrivilegedUnlockUser(args)
}

/**
 * Arguments for {@link hasValidUnlock}.
 */
export type HasValidUnlockArgs = {
  /** Raw Cookie request header, if any. */
  cookieHeader: string | null | undefined
  /** Cookie name prefix (e.g. `payload-pp`). */
  cookiePrefix: string
  /** Collection slug bound into the unlock token. */
  collection: string
  /** Document id bound into the unlock token. */
  id: string
  /** Password version that must match the token claims. */
  version: number
  /** HMAC verification secret. */
  secret: string
  /** Optional Unix epoch seconds for expiry checks. */
  nowSeconds?: number
}

/**
 * Parses a Cookie header into a name→value map.
 * Values are taken as the first matching cookie name (leftmost).
 *
 * @param cookieHeader - Raw Cookie header string.
 * @returns Map of cookie names to decoded values.
 */
function parseCookieHeader(cookieHeader: string): Map<string, string> {
  const map = new Map<string, string>()
  const parts = cookieHeader.split(';')
  for (const part of parts) {
    const trimmed = part.trim()
    if (trimmed.length === 0) {
      continue
    }
    const eq = trimmed.indexOf('=')
    if (eq <= 0) {
      continue
    }
    const name = trimmed.slice(0, eq).trim()
    const rawValue = trimmed.slice(eq + 1).trim()
    if (name.length === 0 || map.has(name)) {
      continue
    }
    try {
      map.set(name, decodeURIComponent(rawValue))
    } catch {
      map.set(name, rawValue)
    }
  }
  return map
}

/**
 * Returns true when the Cookie header carries a valid unlock token for the
 * given collection, document id, and password version.
 *
 * @param args - Cookie header, binding, secret, and optional clock.
 * @returns True only when the scoped cookie verifies.
 */
export function hasValidUnlock(args: HasValidUnlockArgs): boolean {
  const { cookieHeader, cookiePrefix, collection, id, version, secret, nowSeconds } = args
  if (typeof cookieHeader !== 'string' || cookieHeader.length === 0) {
    return false
  }
  const cookies = parseCookieHeader(cookieHeader)
  const cookieName = getUnlockCookieName(cookiePrefix, collection, id)
  const token = cookies.get(cookieName)
  if (typeof token !== 'string' || token.length === 0) {
    return false
  }
  return verifyUnlockToken(
    token,
    secret,
    { collection, id, version },
    nowSeconds,
  )
}

/**
 * Arguments for {@link gateDocumentAfterRead}.
 */
export type GateDocumentAfterReadArgs = {
  /** Document returned from storage / Local API. */
  doc: Record<string, unknown> & { id: string | number }
  /** Collection slug. */
  collection: string
  /** Optional Cookie header from the request. */
  cookieHeader?: string | null
  /** Cookie name prefix. Defaults to {@link DEFAULT_COOKIE_PREFIX}. */
  cookiePrefix?: string
  /** HMAC secret used to verify unlock tokens. */
  secret: string
  /** Optional user for whitelist evaluation. */
  user?: unknown
  /**
   * Whitelist predicate. Defaults to {@link defaultWhitelistUsers}.
   * Must not treat mere authentication as sufficient.
   */
  whitelistUsers?: (args: WhitelistUsersArgs) => boolean
  /** Optional Unix epoch seconds for token expiry. */
  nowSeconds?: number
  /**
   * Top-level fields encrypted at rest — decrypted only on full (unlocked) returns.
   */
  encryptFields?: string[]
  /**
   * Top-level fields copied unredacted onto a locked stub (plugin
   * `publicFields`). Their values are public even for locked documents.
   */
  publicFields?: readonly string[]
  /**
   * Fields a locked stub must carry as empty values, keyed by collection slug
   * (required text fields as `''`, required arrays/blocks as `[]`) so GraphQL
   * non-null types still resolve. When omitted, every string-valued top-level
   * field of the document is redacted to `''` (legacy behaviour for
   * config-less callers) except timestamps and `_status`.
   */
  requiredStubFields?: Readonly<Record<string, readonly StubField[]>>
  /**
   * True when `doc` is the inner `version` object of a version document
   * (`findVersions` / `findVersionByID`). Such docs have no `id`, and are never
   * unlockable with the unlock cookie: only whitelisted readers see them in full.
   */
  isVersion?: boolean
}

/**
 * Reads `passwordProtection` from a document when it is a plain object.
 *
 * @param doc - Document under gate.
 * @returns Protection group or null.
 */
function readPasswordProtection(
  doc: Record<string, unknown>,
): Record<string, unknown> | null {
  const pp = doc.passwordProtection
  if (pp === null || typeof pp !== 'object' || Array.isArray(pp)) {
    return null
  }
  return pp as Record<string, unknown>
}

/**
 * Returns a shallow copy of `doc` with `passwordProtection.hash` removed.
 * Always strips the hash from full-document returns.
 *
 * @param doc - Full document to sanitize.
 * @returns Doc without `passwordProtection.hash`.
 */
function stripHash(doc: Record<string, unknown>): Record<string, unknown> {
  const pp = readPasswordProtection(doc)
  if (pp === null) {
    return { ...doc }
  }
  const { hash: _hash, ...restPp } = pp
  return {
    ...doc,
    passwordProtection: restPp,
  }
}

/** Keys never redacted to `''` by the legacy (config-less) stub: not strings. */
const LEGACY_NON_STRING_KEYS: ReadonlySet<string> = new Set([
  'createdAt',
  'updatedAt',
  'deletedAt',
  '_status',
])

/**
 * Builds the public stub for a locked document: `id` (absent for version
 * docs), `passwordProtected: true`, the plugin's `publicFields` unredacted and
 * the minimal empty value for fields GraphQL declares non-null. Everything
 * else (timestamps, `_status`, dates, numbers, optional content) is omitted.
 * Never includes `passwordProtection`, content or ciphertext.
 *
 * @param doc - Original document (may include title/body).
 * @param collection - Collection slug (selects the required-field list).
 * @param args - Gate args carrying `publicFields` / `requiredStubFields`.
 * @returns Redacted stub safe for REST/GraphQL lists.
 */
function lockedStub(
  doc: Record<string, unknown>,
  collection: string,
  args: Pick<GateDocumentAfterReadArgs, 'publicFields' | 'requiredStubFields' | 'isVersion'>,
): PasswordProtectedStub {
  const stub: Record<string, unknown> =
    args.isVersion === true
      ? { passwordProtected: true }
      : { id: doc['id'], passwordProtected: true }
  const reserved = new Set(['id', 'passwordProtected', 'passwordProtection'])
  for (const name of args.publicFields ?? []) {
    if (!reserved.has(name) && Object.prototype.hasOwnProperty.call(doc, name)) {
      stub[name] = doc[name]
    }
  }
  const required = args.requiredStubFields
  if (required !== undefined) {
    for (const f of required[collection] ?? []) {
      if (!(f.name in stub)) {
        stub[f.name] = Array.isArray(f.empty) ? [] : f.empty
      }
    }
  } else {
    for (const [key, value] of Object.entries(doc)) {
      if (reserved.has(key) || key in stub || LEGACY_NON_STRING_KEYS.has(key)) continue
      if (typeof value === 'string') {
        stub[key] = ''
      }
    }
  }
  return stub as PasswordProtectedStub
}

/**
 * Gates a document after read: locked docs become stubs unless the user is
 * whitelisted or a valid unlock cookie is present. Always strips
 * `passwordProtection.hash` from full-document returns.
 *
 * @param args - Document, collection, secret, optional cookies/user/whitelist.
 * @returns Full sanitized doc, or a password-protected stub.
 */
export function gateDocumentAfterRead(args: GateDocumentAfterReadArgs): Record<string, unknown> {
  assertPlainObject(args, 'gateDocumentAfterRead args')
  assertPlainObject(args.doc, 'doc')
  assertNonEmptyString(args.collection, 'collection')
  if (typeof args.secret !== 'string') {
    throw new TypeError('secret must be a string')
  }
  if (args.isVersion !== true && !('id' in args.doc)) {
    throw new TypeError('doc.id is required')
  }

  const {
    doc,
    collection,
    secret,
    cookieHeader,
    cookiePrefix = DEFAULT_COOKIE_PREFIX,
    user,
    whitelistUsers = defaultWhitelistUsers,
    nowSeconds,
    encryptFields,
  } = args

  const pp = readPasswordProtection(doc)
  // A version snapshot without a readable protection group fails closed.
  const enabled =
    args.isVersion === true && pp === null
      ? Object.keys(doc).length > 0
      : pp?.enabled === true

  /**
   * Sanitizes a full document: strip hash, optionally decrypt at-rest fields.
   *
   * @param full - Document allowed for this reader.
   */
  const finalizeFull = (full: Record<string, unknown>): Record<string, unknown> => {
    let next = stripHash(full)
    if (encryptFields !== undefined && encryptFields.length > 0 && secret.length > 0) {
      next = decryptDocumentFields(next, encryptFields, secret)
    }
    return next
  }

  if (!enabled) {
    return finalizeFull(doc)
  }

  if (whitelistUsers({ user, doc, collection })) {
    return finalizeFull(doc)
  }

  // Historical versions are never unlockable by the unlock cookie.
  if (args.isVersion === true) {
    return lockedStub(doc, collection, args)
  }

  const versionRaw = pp?.version
  const version =
    typeof versionRaw === 'number' && Number.isInteger(versionRaw) && versionRaw >= 0
      ? versionRaw
      : -1

  if (
    version >= 0 &&
    hasValidUnlock({
      cookieHeader,
      cookiePrefix,
      collection,
      id: String(doc.id),
      version,
      secret,
      ...(nowSeconds !== undefined ? { nowSeconds } : {}),
    })
  ) {
    return finalizeFull(doc)
  }

  return lockedStub(doc, collection, args)
}

/**
 * Gates each document in a list (REST `find` / list responses).
 * Same rules as {@link gateDocumentAfterRead} per item.
 *
 * @param docs - Documents from a list query.
 * @param args - Shared gate args without `doc` (applied to each item).
 * @returns Array of stubs or sanitized docs.
 */
export function gateDocumentsAfterRead(
  docs: Array<Record<string, unknown> & { id: string | number }>,
  args: Omit<GateDocumentAfterReadArgs, 'doc'>,
): Record<string, unknown>[] {
  if (!Array.isArray(docs)) {
    throw new TypeError('docs must be an array')
  }
  assertPlainObject(args, 'gateDocumentsAfterRead args')
  return docs.map((doc) => gateDocumentAfterRead({ ...args, doc }))
}

/**
 * Recursively gates nested objects that look like password-protected documents
 * (have `id` + `passwordProtection`). Used when `depth > 0` populates relations.
 *
 * The root document is gated with `rootCollection`. Nested docs use
 * `nestedCollection` when provided; otherwise nested locked docs are stubbed
 * unless whitelisted (collection slug for nested tokens defaults to
 * `nestedCollection` or `'unknown'` when verifying unlock — prefer passing
 * relation collection slugs via `resolveNestedCollection`).
 *
 * @param args - Root doc gate args plus optional nested collection resolver.
 * @returns Gated root with nested protected docs also gated/stubbed.
 */
export function gateDocumentTree(
  args: GateDocumentAfterReadArgs & {
    /**
     * Resolves the collection slug for a nested document (relationship populate).
     * Required for nested unlock cookies to verify; without it nested unlock
     * tokens cannot match and locked nested docs stay stubbed (safe default).
     */
    resolveNestedCollection?: (node: Record<string, unknown>) => string | undefined
  },
): Record<string, unknown> {
  const gatedRoot = gateDocumentAfterRead(args)
  // Stubs have no nested content to walk.
  if (gatedRoot['passwordProtected'] === true) {
    return gatedRoot
  }
  // Root is already gated — walk children only so we do not re-enter the
  // passwordProtection shape check on the root (avoids infinite recursion).
  const seen = new Set<object>()
  seen.add(gatedRoot)
  /** @type {Record<string, unknown>} */
  const out: Record<string, unknown> = {}
  for (const [key, child] of Object.entries(gatedRoot)) {
    out[key] = gateNestedValues(child, args, seen)
  }
  return out
}

/**
 * Walks arrays/objects and gates any nested password-protected document shapes.
 *
 * @param value - Current node.
 * @param rootArgs - Gate args from the root request (cookies/user/secret).
 * @param seen - Cycle guard for object identity.
 * @returns Gated deep clone of value.
 */
function gateNestedValues(
  value: unknown,
  rootArgs: GateDocumentAfterReadArgs & {
    resolveNestedCollection?: (node: Record<string, unknown>) => string | undefined
  },
  seen: Set<object>,
): unknown {
  if (value === null || typeof value !== 'object') {
    return value
  }
  if (seen.has(value as object)) {
    return value
  }
  seen.add(value as object)

  if (Array.isArray(value)) {
    return value.map((item) => gateNestedValues(item, rootArgs, seen))
  }

  const record = value as Record<string, unknown>
  if (isPasswordProtectedDocShape(record)) {
    const nestedCollection =
      rootArgs.resolveNestedCollection?.(record) ??
      (typeof record['collection'] === 'string' ? record['collection'] : undefined)
    // Without a collection slug, still stub locked nested docs (fail closed).
    const collection = nestedCollection ?? '__nested__'
    const gated = gateDocumentAfterRead({
      doc: record as Record<string, unknown> & { id: string | number },
      collection,
      secret: rootArgs.secret,
      ...(rootArgs.cookieHeader !== undefined
        ? { cookieHeader: rootArgs.cookieHeader }
        : {}),
      ...(rootArgs.cookiePrefix !== undefined
        ? { cookiePrefix: rootArgs.cookiePrefix }
        : {}),
      ...(rootArgs.user !== undefined ? { user: rootArgs.user } : {}),
      ...(rootArgs.whitelistUsers !== undefined
        ? { whitelistUsers: rootArgs.whitelistUsers }
        : {}),
      ...(rootArgs.nowSeconds !== undefined
        ? { nowSeconds: rootArgs.nowSeconds }
        : {}),
      ...(rootArgs.encryptFields !== undefined
        ? { encryptFields: rootArgs.encryptFields }
        : {}),
      ...(rootArgs.publicFields !== undefined
        ? { publicFields: rootArgs.publicFields }
        : {}),
      ...(rootArgs.requiredStubFields !== undefined
        ? { requiredStubFields: rootArgs.requiredStubFields }
        : {}),
    })
    if (gated['passwordProtected'] === true) {
      return gated
    }
    // Full nested doc: walk its fields without re-matching this node as a doc.
    seen.add(gated)
    /** @type {Record<string, unknown>} */
    const nestedOut: Record<string, unknown> = {}
    for (const [key, child] of Object.entries(gated)) {
      nestedOut[key] = gateNestedValues(child, rootArgs, seen)
    }
    return nestedOut
  }

  /** @type {Record<string, unknown>} */
  const out: Record<string, unknown> = {}
  for (const [key, child] of Object.entries(record)) {
    out[key] = gateNestedValues(child, rootArgs, seen)
  }
  return out
}

/**
 * True when a value looks like a populated document with passwordProtection.
 *
 * @param record - Object node.
 * @returns Whether to treat as a gateable document.
 */
function isPasswordProtectedDocShape(record: Record<string, unknown>): boolean {
  if (!('id' in record)) {
    return false
  }
  const id = record['id']
  if (typeof id !== 'string' && typeof id !== 'number') {
    return false
  }
  const pp = record['passwordProtection']
  return pp !== null && typeof pp === 'object' && !Array.isArray(pp)
}
