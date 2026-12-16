/**
 * Safe Local API loaders that always apply the password gate.
 *
 * Prefer these over raw `payload.findByID` / `find` on public surfaces.
 * They load with `overrideAccess: true` (so field hooks still run), then gate
 * the result for the visitor — never return the raw Local API document.
 *
 * Loads use {@link DOCUMENT_PASSWORD_INTERNAL_CONTEXT} so collection afterRead
 * does not stub first; visitor cookies are applied once in {@link getPasswordGatedDoc}.
 */
import { DOCUMENT_PASSWORD_INTERNAL_CONTEXT } from '../endpoints/payloadHandlers.js'
import type { WhitelistUsersArgs } from '../hooks/afterReadGate.js'
import { gateWithPolicy, resolveGatePolicy } from './resolveGate.js'
import { assertNonEmptyString, assertPlainObject } from '../internal/assert.js'

/**
 * Minimal Payload-like API used by gated find helpers.
 * Structural and intentionally loose so real `Payload` / `BasePayload`
 * instances assign without casts (method syntax keeps params bivariant).
 */
export interface PasswordGatedPayload {
  /** Runtime HMAC secret (Payload may transform config.secret). */
  secret: string
  /**
   * Local API findByID — accept Payload’s fuller arg object.
   *
   * @param args - Collection, id, plus any Payload Local API options.
   */
  // `object` keeps Payload / mocks assignable without brittle Local API generics.
  findByID(args: object): Promise<unknown>
  /**
   * Local API find — accept Payload’s fuller arg object.
   *
   * @param args - Collection plus any Payload Local API options.
   */
  find(args: object): Promise<{
    docs: unknown[]
    [k: string]: unknown
  }>
}

/**
 * Narrows an unknown Local API doc to the gate’s expected shape.
 *
 * @param doc - Value from findByID / find.
 * @returns Doc with id.
 */
function asGatedDoc(
  doc: unknown,
): Record<string, unknown> & { id: string | number } {
  if (doc === null || typeof doc !== 'object' || !('id' in doc)) {
    throw new TypeError('expected document with id')
  }
  const id = (doc as { id: unknown }).id
  if (typeof id !== 'string' && typeof id !== 'number') {
    throw new TypeError('document id must be string or number')
  }
  return doc as Record<string, unknown> & { id: string | number }
}

/**
 * Shared args for gated Local API helpers.
 */
export type FindPasswordGatedBaseArgs = {
  /** Payload instance. */
  payload: PasswordGatedPayload
  /** Collection slug. */
  collection: string
  /** Cookie header from the incoming request. */
  cookies?: string
  /** Cookie name prefix. Defaults to the plugin-configured prefix. */
  cookiePrefix?: string
  /** Optional user for whitelist. */
  user?: unknown
  /**
   * Whitelist predicate (sync or async). Defaults to the plugin-configured
   * `whitelistUsers`, else the default privileged-user policy.
   */
  whitelistUsers?: (args: WhitelistUsersArgs) => boolean | Promise<boolean>
  /** Local API depth. */
  depth?: number
  /** Draft read. */
  draft?: boolean
}

/**
 * Loads one document via Local API and always applies the password gate.
 *
 * @param args - Payload, collection, id, cookies/user.
 * @returns Gated doc or `{ id, passwordProtected: true }`.
 */
export async function findPasswordGatedByID(
  args: FindPasswordGatedBaseArgs & { id: string | number },
): Promise<Record<string, unknown>> {
  assertPlainObject(args, 'findPasswordGatedByID args')
  assertPlainObject(args.payload, 'payload')
  assertNonEmptyString(args.collection, 'collection')
  if (args.id === undefined || args.id === null || args.id === '') {
    throw new TypeError('id is required')
  }
  if (typeof args.payload.findByID !== 'function') {
    throw new TypeError('payload.findByID must be a function')
  }
  if (typeof args.payload.secret !== 'string') {
    throw new TypeError('payload.secret must be a string')
  }

  const doc = asGatedDoc(
    await args.payload.findByID({
      collection: args.collection,
      id: args.id,
      overrideAccess: true,
      // Skip collection afterRead stub; we gate below with visitor cookies.
      context: { [DOCUMENT_PASSWORD_INTERNAL_CONTEXT]: true },
      ...(args.depth !== undefined ? { depth: args.depth } : {}),
      ...(args.draft !== undefined ? { draft: args.draft } : {}),
    } as object),
  )
  return gateWithPolicy({
    doc,
    collection: args.collection,
    secret: args.payload.secret,
    cookies: args.cookies,
    user: args.user,
    policy: resolveGatePolicy(args.payload, args),
  })
}

/**
 * Loads a list via Local API and gates each document.
 *
 * @param args - Payload, collection, cookies/user, optional where/limit.
 * @returns Find result with gated `docs`.
 */
export async function findPasswordGated(
  args: FindPasswordGatedBaseArgs & {
    where?: unknown
    limit?: number
  },
): Promise<{
  docs: Record<string, unknown>[]
  [k: string]: unknown
}> {
  assertPlainObject(args, 'findPasswordGated args')
  assertPlainObject(args.payload, 'payload')
  assertNonEmptyString(args.collection, 'collection')
  if (typeof args.payload.find !== 'function') {
    throw new TypeError('payload.find must be a function')
  }
  if (typeof args.payload.secret !== 'string') {
    throw new TypeError('payload.secret must be a string')
  }

  const result = await args.payload.find({
    collection: args.collection,
    overrideAccess: true,
    // Skip collection afterRead stub; we gate each doc below with visitor cookies.
    context: { [DOCUMENT_PASSWORD_INTERNAL_CONTEXT]: true },
    ...(args.depth !== undefined ? { depth: args.depth } : {}),
    ...(args.draft !== undefined ? { draft: args.draft } : {}),
    ...(args.limit !== undefined ? { limit: args.limit } : {}),
    ...(args.where !== undefined ? { where: args.where } : {}),
  } as object)
  const policy = resolveGatePolicy(args.payload, args)
  const docs = await Promise.all(
    result.docs.map((raw) =>
      gateWithPolicy({
        doc: asGatedDoc(raw),
        collection: args.collection,
        secret: args.payload.secret,
        cookies: args.cookies,
        user: args.user,
        policy,
      }),
    ),
  )
  return { ...result, docs }
}
