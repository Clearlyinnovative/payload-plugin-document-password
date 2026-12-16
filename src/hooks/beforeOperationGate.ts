/**
 * beforeOperation hooks that close select/where bypass oracles on reads.
 *
 * - Select omitting `passwordProtection` would skip the afterRead gate — force
 *   include it, then strip from the response when the caller did not ask.
 * - Where / sort / distinct on content fields can oracle locked plaintext —
 *   unprivileged callers get a 400 error naming the path (never the value)
 *   unless the path is `id`, `createdAt`, `updatedAt`, `_status`,
 *   `passwordProtection.enabled` or one of the plugin's `publicFields`.
 *
 * encryptFields is still recommended for defense in depth.
 */
import { DOCUMENT_PASSWORD_INTERNAL_CONTEXT } from '../endpoints/payloadHandlers.js'
import { isPrivilegedUnlockUser } from './whitelist.js'
import type { DocumentPasswordPluginOptions } from '../contract.js'
import {
  createDisallowedQueryError,
  firstDisallowedSortPath,
  firstDisallowedWherePath,
  isPublicQueryPath,
  isTrustedServerCall,
  normalizeQueryPath,
  toPublicFieldSet,
} from '../internal/queryPolicy.js'

/**
 * Context key: afterRead should strip `passwordProtection` from the response
 * because the caller did not originally select it.
 */
export const STRIP_PASSWORD_PROTECTION_CONTEXT =
  'documentPasswordStripPasswordProtection' as const

/**
 * Portable beforeOperation args (structural — no hard Payload import).
 */
export type BeforeOperationGateArgs = {
  /** Operation name from Payload. */
  operation?: string
  /** Mutable operation args (select / where). */
  args?: Record<string, unknown>
  /** Shared request context. */
  context?: Record<string, unknown>
  /** Request with user / context. */
  req?: {
    user?: unknown
    context?: Record<string, unknown>
  }
}

/**
 * True when this read should skip public hardening (internal load or privileged).
 *
 * @param args - beforeOperation args.
 * @param whitelistUsers - Optional plugin whitelist (async ok).
 * @param collection - Collection slug.
 */
async function isTrustedRead(
  args: BeforeOperationGateArgs,
  whitelistUsers: DocumentPasswordPluginOptions['whitelistUsers'] | undefined,
  collection: string,
): Promise<boolean> {
  const ctx = args.context ?? args.req?.context
  if (ctx?.[DOCUMENT_PASSWORD_INTERNAL_CONTEXT] === true) {
    return true
  }
  const user = args.req?.user
  const doc = {} as Record<string, unknown>
  if (whitelistUsers !== undefined) {
    return Boolean(await whitelistUsers({ user, doc, collection }))
  }
  return isPrivilegedUnlockUser({ user, doc, collection })
}

/**
 * Marks a gated read response as per-user: `Cache-Control: private, no-store`
 * and `Vary: Cookie`, via `req.responseHeaders` (merged by Payload REST).
 *
 * @param req - Payload request (responseHeaders created when absent).
 */
export function markResponsePrivate(req: unknown): void {
  if (req === null || typeof req !== 'object') {
    return
  }
  const r = req as { responseHeaders?: unknown }
  if (!(r.responseHeaders instanceof Headers)) {
    try {
      r.responseHeaders = new Headers()
    } catch {
      return
    }
  }
  const h = r.responseHeaders as Headers
  h.set('Cache-Control', 'private, no-store')
  const vary = h.get('Vary') ?? ''
  if (!/(^|,)\s*(cookie|\*)\s*(,|$)/i.test(vary)) {
    h.set('Vary', vary.length > 0 ? `${vary}, Cookie` : 'Cookie')
  }
}

/**
 * Ensures select includes passwordProtection so afterRead can gate.
 * Records whether to strip it after the gate.
 *
 * @param args - Mutable operation args.
 * @param context - Shared context bag.
 */
export function forcePasswordProtectionSelect(
  args: Record<string, unknown>,
  context: Record<string, unknown> | undefined,
  versions = false,
): void {
  const select = args['select']
  if (select === null || select === undefined || typeof select !== 'object') {
    return
  }
  if (Array.isArray(select)) {
    return
  }
  const selectObj = select as Record<string, unknown>
  if (versions) {
    // Version queries select inside the `version` wrapper.
    const inner = selectObj['version']
    if (inner === null || typeof inner !== 'object' || Array.isArray(inner)) {
      return
    }
    const innerObj = inner as Record<string, unknown>
    if (context !== undefined) {
      context[STRIP_PASSWORD_PROTECTION_CONTEXT] = !Object.prototype.hasOwnProperty.call(
        innerObj,
        'passwordProtection',
      )
    }
    args['select'] = { ...selectObj, version: { ...innerObj, passwordProtection: true } }
    return
  }
  const originallySelected = Object.prototype.hasOwnProperty.call(
    selectObj,
    'passwordProtection',
  )
  if (context !== undefined) {
    context[STRIP_PASSWORD_PROTECTION_CONTEXT] = !originallySelected
  }
  args['select'] = {
    ...selectObj,
    passwordProtection: true,
  }
}

/**
 * True when `args.select` is shaped like a version query's select
 * (`{ version: { … } }`) and the collection has no field named `version`.
 *
 * @param args - Operation args.
 * @param fieldNames - Top-level field names of the collection.
 */
function versionSelectOf(
  args: Record<string, unknown>,
  fieldNames: ReadonlySet<string>,
): boolean {
  const select = args['select']
  if (select === null || typeof select !== 'object' || Array.isArray(select)) return false
  const inner = (select as Record<string, unknown>)['version']
  return !fieldNames.has('version') && inner !== null && typeof inner === 'object'
}

/**
 * Builds a beforeOperation hook for opted-in collections.
 *
 * @param options - Collection slug and optional whitelist.
 * @returns Async beforeOperation hook.
 */
export function createBeforeOperationGateHook(options: {
  /** Collection slug. */
  collection: string
  /** Optional plugin whitelist. */
  whitelistUsers?: DocumentPasswordPluginOptions['whitelistUsers']
  /** Plugin `publicFields`: queryable by anyone and kept on stubs. */
  publicFields?: readonly string[]
  /**
   * True when a path (relative to the doc, no `version.` prefix) traverses a
   * relationship into non-public data of a protected collection.
   */
  resolveRemote?: (collection: string, path: string) => boolean
  /** Top-level field names of the collection (disambiguates version paths). */
  fieldNames?: ReadonlySet<string>
  /** Checks the `joins` argument for paths into protected collections. */
  joinGuard?: (collection: string, joins: unknown) => { path: string; kind: 'where' | 'sort' } | undefined
}): (hookArgs: BeforeOperationGateArgs) => Promise<Record<string, unknown> | void> {
  const { collection, whitelistUsers, resolveRemote, joinGuard } = options
  const publicFields = toPublicFieldSet(options.publicFields)
  const fieldNames: ReadonlySet<string> = options.fieldNames ?? new Set<string>()

  /**
   * Hardens read operations against select/where oracles.
   *
   * @param hookArgs - Payload beforeOperation args.
   * @returns Possibly rewritten args, or void.
   */
  return async function beforeOperationGate(
    hookArgs: BeforeOperationGateArgs,
  ): Promise<Record<string, unknown> | void> {
    const op = hookArgs.operation
    // Payload reports findVersions / findVersionByID as plain `read` (like
    // find / findByID); only countVersions is distinguishable by name.
    const isCountVersions = op === 'countVersions'
    const isRead =
      op === 'read' ||
      op === 'find' ||
      op === 'findByID' ||
      op === 'readDistinct' ||
      op === 'count' ||
      isCountVersions
    if (op === 'update' || op === 'delete') {
      // Bulk update/delete `where` is the same oracle (the response reports
      // which documents matched): apply the public-path rule to non-trusted callers.
      const where = hookArgs.args?.['where']
      if (where === undefined || where === null) return
      if (isTrustedServerCall(hookArgs.req)) return
      if (await isTrustedRead(hookArgs, whitelistUsers, collection)) return
      const writePolicy = { publicFields, versions: false as const, fieldNames }
      const badWrite = firstDisallowedWherePath(where, (path) => {
        if (!isPublicQueryPath(path, writePolicy)) return false
        return resolveRemote === undefined || !resolveRemote(collection, normalizeQueryPath(path))
      })
      if (badWrite !== undefined) {
        throw await createDisallowedQueryError(badWrite, 'where')
      }
      return
    }
    if (!isRead) {
      return
    }

    // Result depends on the unlock cookie / user: never shared-cacheable.
    markResponsePrivate(hookArgs.req)

    const args = hookArgs.args
    if (args === undefined || typeof args !== 'object') {
      return
    }

    // Payload shares RequestContext on hookArgs.context and req.context —
    // stamp both so afterRead can strip when select omitted passwordProtection.
    const contexts = [hookArgs.context, hookArgs.req?.context].filter(
      (c): c is Record<string, unknown> =>
        c !== undefined && c !== null && typeof c === 'object',
    )
    const primary = contexts[0]
    forcePasswordProtectionSelect(args, primary, versionSelectOf(args, fieldNames))
    if (primary !== undefined) {
      for (const ctx of contexts) {
        if (ctx !== primary) {
          ctx[STRIP_PASSWORD_PROTECTION_CONTEXT] =
            primary[STRIP_PASSWORD_PROTECTION_CONTEXT]
        }
      }
    }

    if (await isTrustedRead(hookArgs, whitelistUsers, collection)) {
      return args
    }

    const policy = {
      publicFields,
      versions: isCountVersions ? (true as const) : ('auto' as const),
      fieldNames,
    }
    const allowed = (path: string): boolean => {
      if (!isPublicQueryPath(path, policy)) return false
      if (resolveRemote === undefined) return true
      const p = normalizeQueryPath(path)
      // Check both readings of the path (document / version wrapper).
      return !resolveRemote(collection, p) && !resolveRemote(collection, p.replace(/^version\./, ''))
    }

    // Unprivileged readers may only reference public paths. Reject (400, path
    // only — never the compared value) instead of silently rewriting the query.
    const badJoin = joinGuard?.(collection, args['joins'])
    if (badJoin !== undefined) {
      throw await createDisallowedQueryError(badJoin.path, badJoin.kind)
    }
    const badWhere = firstDisallowedWherePath(args['where'], allowed)
    if (badWhere !== undefined) {
      throw await createDisallowedQueryError(badWhere, 'where')
    }
    const badSort = firstDisallowedSortPath(args['sort'], allowed)
    if (badSort !== undefined) {
      throw await createDisallowedQueryError(badSort.replace(/^[-+]/, ''), 'sort')
    }
    // findDistinct on a content field would return locked values directly.
    if (op === 'readDistinct') {
      const field = args['field']
      if (typeof field !== 'string' || !allowed(field)) {
        throw await createDisallowedQueryError(typeof field === 'string' ? field : '(missing)', 'field')
      }
    }
    return args
  }
}

/**
 * Strips `passwordProtection` from a gated doc when the caller did not select it.
 *
 * @param doc - Gated document or stub.
 * @param reqContext - Request / hook context.
 * @returns Doc without passwordProtection when strip flag is set.
 */
export function stripPasswordProtectionIfNotSelected(
  doc: Record<string, unknown>,
  reqContext: Record<string, unknown> | undefined,
): Record<string, unknown> {
  if (reqContext?.[STRIP_PASSWORD_PROTECTION_CONTEXT] !== true) {
    return doc
  }
  if (!('passwordProtection' in doc)) {
    return doc
  }
  const { passwordProtection: _pp, ...rest } = doc
  return rest
}
