/**
 * Cross-collection query guard.
 *
 * A collection that is NOT password-protected can still filter or sort through
 * a relationship / upload / join into a protected collection
 * (`GET /api/posts?where[page.body][like]=…`). The protected collection's own
 * `beforeOperation` hook never runs for that query, so without this guard the
 * relationship becomes a one-hop oracle for locked content.
 *
 * For unprivileged reads, a `where` condition, `sort` key or distinct `field`
 * whose path reaches a non-public field of a protected collection is rejected
 * with a 400 error that names the path (never the compared value). Public
 * targets are `id`, `createdAt`, `updatedAt`, `_status`,
 * `passwordProtection.enabled` and the plugin's `publicFields`.
 */
import type { DocumentPasswordPluginOptions } from '../contract.js'
import { DOCUMENT_PASSWORD_INTERNAL_CONTEXT } from '../endpoints/payloadHandlers.js'
import {
  createDisallowedQueryError,
  isPublicQueryPath,
  isTrustedServerCall,
  normalizeQueryPath,
  sortTokens,
  firstDisallowedSortPath,
  firstDisallowedWherePath,
} from '../internal/queryPolicy.js'
import { isPrivilegedUnlockUser } from './whitelist.js'

/** Fields of a protected collection that may be traversed into from elsewhere. */
const REMOTE_ALLOWLIST = new Set([
  'id',
  'createdAt',
  'updatedAt',
  '_status',
  'passwordProtection.enabled',
])

/** Minimal structural view of a Payload field config. */
type FieldLike = {
  type?: string
  name?: string
  fields?: FieldLike[]
  blocks?: Array<{ fields?: FieldLike[] }>
  tabs?: Array<{ name?: string; fields?: FieldLike[] }>
  relationTo?: string | string[]
  collection?: string | string[]
}

/** Minimal structural view of a Payload collection config. */
export type CollectionLike = { slug: string; fields?: unknown }

/**
 * Lists the named fields reachable at one level, flattening unnamed layout
 * containers (row, collapsible, unnamed tabs).
 *
 * @param fields - Field configs at one level.
 * @returns Named fields at this level.
 */
function namedFields(fields: FieldLike[] | undefined): FieldLike[] {
  const out: FieldLike[] = []
  for (const f of fields ?? []) {
    if (f === null || typeof f !== 'object') continue
    if (f.type === 'tabs') {
      for (const tab of f.tabs ?? []) {
        if (typeof tab.name === 'string' && tab.name.length > 0) {
          out.push({ type: 'group', name: tab.name, fields: tab.fields ?? [] })
        } else {
          out.push(...namedFields(tab.fields))
        }
      }
    } else if (typeof f.name === 'string' && f.name.length > 0) {
      out.push(f)
    } else if (Array.isArray(f.fields)) {
      out.push(...namedFields(f.fields))
    }
  }
  return out
}

/**
 * Child fields of a structural field (group/array/blocks).
 *
 * @param f - Field config.
 * @returns Child fields, or null when the field is a leaf.
 */
function childFields(f: FieldLike): FieldLike[] | null {
  if (f.type === 'group' || f.type === 'array') return f.fields ?? []
  if (f.type === 'blocks') return (f.blocks ?? []).flatMap((b) => b.fields ?? [])
  return null
}

/**
 * Creates a resolver that says whether a dotted query path, starting at the
 * given collection, reaches non-allowlisted data of a protected collection.
 *
 * @param collections - All collection configs.
 * @param protectedSlugs - Password-protected collection slugs.
 */
export function createProtectedPathResolver(
  collections: CollectionLike[],
  protectedSlugs: ReadonlySet<string>,
  publicFields: readonly string[] = [],
): (collection: string, path: string) => boolean {
  const publicSet = new Set(publicFields)
  const bySlug = new Map<string, FieldLike[]>()
  for (const c of collections) {
    bySlug.set(c.slug, Array.isArray(c.fields) ? (c.fields as FieldLike[]) : [])
  }

  /**
   * Walks `segments` from `fields`, following relations into other collections.
   *
   * @param fields - Fields at the current level.
   * @param segments - Remaining path segments.
   * @param depth - Recursion guard.
   */
  function walk(fields: FieldLike[], segments: string[], depth: number): boolean {
    if (segments.length === 0 || depth > 16) return false
    const [head, ...rest] = segments
    const candidates = namedFields(fields).filter((f) => f.name === head)
    for (const f of candidates) {
      const children = childFields(f)
      if (children !== null) {
        if (walk(children, rest, depth + 1)) return true
        continue
      }
      const targets =
        f.type === 'relationship' || f.type === 'upload'
          ? f.relationTo
          : f.type === 'join'
            ? f.collection
            : undefined
      if (targets === undefined) continue
      const polymorphic = Array.isArray(targets)
      const slugs = polymorphic ? targets : [targets]
      let remaining = rest
      if (polymorphic && remaining[0] === 'value') remaining = remaining.slice(1)
      else if (polymorphic && remaining[0] === 'relationTo') continue
      if (remaining.length === 0) continue
      for (const slug of slugs) {
        if (
          protectedSlugs.has(slug) &&
          !REMOTE_ALLOWLIST.has(remaining.join('.')) &&
          !publicSet.has(remaining[0] ?? '')
        ) {
          return true
        }
        const target = bySlug.get(slug)
        if (target !== undefined && walk(target, remaining, depth + 1)) return true
      }
    }
    return false
  }

  return (collection: string, path: string): boolean => {
    const fields = bySlug.get(collection)
    if (fields === undefined) return false
    const segments = normalizeQueryPath(path).split('.').filter((s) => s.length > 0 && !/^\d+$/.test(s))
    return walk(fields, segments, 0)
  }
}

/** A rejected query path found inside a `joins` argument. */
export type JoinViolation = { path: string; kind: 'where' | 'sort' }

/**
 * Creates a checker for the `joins` argument of a read (`?joins[rel][where]=…`).
 * A join's `where` / `sort` run against the joined collection, so when that is
 * a protected collection every path must be public — otherwise the join result
 * becomes an oracle for locked content.
 *
 * @param collections - All collection configs.
 * @param protectedSlugs - Password-protected collection slugs.
 * @param publicFields - Plugin `publicFields`.
 * @param resolve - Remote-path resolver from {@link createProtectedPathResolver}.
 * @returns `(collection, joins) => first violation | undefined`.
 */
export function createJoinGuard(
  collections: CollectionLike[],
  protectedSlugs: ReadonlySet<string>,
  publicFields: readonly string[],
  resolve: (collection: string, path: string) => boolean,
): (collection: string, joins: unknown) => JoinViolation | undefined {
  const bySlug = new Map<string, FieldLike[]>()
  for (const c of collections) {
    bySlug.set(c.slug, Array.isArray(c.fields) ? (c.fields as FieldLike[]) : [])
  }
  const publicSet = new Set(publicFields)

  /** Collections a (possibly nested) join field points at. */
  const targetsOf = (fields: FieldLike[], segments: string[], depth: number): string[] => {
    if (segments.length === 0 || depth > 8) return []
    const [head, ...rest] = segments
    const out: string[] = []
    for (const f of namedFields(fields).filter((x) => x.name === head)) {
      if (f.type === 'join' && rest.length === 0 && f.collection !== undefined) {
        out.push(...(Array.isArray(f.collection) ? f.collection : [f.collection]))
        continue
      }
      const children = childFields(f)
      if (children !== null) out.push(...targetsOf(children, rest, depth + 1))
    }
    return out
  }

  return (collection, joins) => {
    if (joins === null || typeof joins !== 'object' || Array.isArray(joins)) return undefined
    const fields = bySlug.get(collection)
    if (fields === undefined) return undefined
    for (const [name, def] of Object.entries(joins as Record<string, unknown>)) {
      if (def === null || typeof def !== 'object') continue
      const protectedTargets = targetsOf(fields, name.split('.'), 0).filter((t) =>
        protectedSlugs.has(t),
      )
      if (protectedTargets.length === 0) continue
      const allowed = (path: string): boolean => {
        const p = normalizeQueryPath(path)
        return (
          isPublicQueryPath(p, { publicFields: publicSet, versions: false }) &&
          protectedTargets.every((t) => !resolve(t, p))
        )
      }
      const { where, sort } = def as { where?: unknown; sort?: unknown }
      const badWhere = firstDisallowedWherePath(where, allowed)
      if (badWhere !== undefined) return { path: badWhere, kind: 'where' }
      const badSort = sortTokens(sort).find((t) => !allowed(t))
      if (badSort !== undefined) return { path: badSort.replace(/^[-+]/, ''), kind: 'sort' }
    }
    return undefined
  }
}

/** Read operations this guard rewrites. */
const READ_OPS = new Set([
  'read',
  'find',
  'findByID',
  'count',
  'readDistinct',
  'findVersions',
  'countVersions',
  'findVersionByID',
  'update',
  'delete',
])

/**
 * beforeOperation hook for collections that are not password-protected.
 *
 * @param options - Resolver, collection slug and optional whitelist.
 * @returns Payload beforeOperation hook.
 */
export function createRelationalQueryGuardHook(options: {
  collection: string
  resolve: (collection: string, path: string) => boolean
  /** Checker for the `joins` argument (see {@link createJoinGuard}). */
  joinGuard?: (collection: string, joins: unknown) => JoinViolation | undefined
  whitelistUsers?: DocumentPasswordPluginOptions['whitelistUsers']
}): (hookArgs: {
  operation?: string
  args?: Record<string, unknown>
  context?: Record<string, unknown>
  req?: { user?: unknown; context?: Record<string, unknown>; payloadAPI?: unknown }
}) => Promise<Record<string, unknown> | void> {
  const { collection, resolve, whitelistUsers, joinGuard } = options
  return async function relationalQueryGuard(hookArgs) {
    if (!READ_OPS.has(hookArgs.operation ?? '')) return
    const args = hookArgs.args
    if (args === undefined || args === null || typeof args !== 'object') return
    /**
     * True when the path reaches no non-public data of a protected collection.
     * `read` is shared by find and findVersions, so both readings are checked.
     */
    const allowed = (path: string): boolean => {
      const p = normalizeQueryPath(path)
      return !resolve(collection, p) && !resolve(collection, p.replace(/^version\./, ''))
    }
    const badWhere = firstDisallowedWherePath(args['where'], allowed)
    const badSort = firstDisallowedSortPath(args['sort'], allowed)
    const field = typeof args['field'] === 'string' ? args['field'] : undefined
    const badField = field !== undefined && !allowed(field) ? field : undefined
    const badJoin = joinGuard?.(collection, args['joins'])
    if (
      badWhere === undefined &&
      badSort === undefined &&
      badField === undefined &&
      badJoin === undefined
    ) {
      return
    }

    const ctx = hookArgs.context ?? hookArgs.req?.context
    if (ctx?.[DOCUMENT_PASSWORD_INTERNAL_CONTEXT] === true) return
    // Trusted server code (Local API, no user) may bulk-write by any where.
    if ((hookArgs.operation === 'update' || hookArgs.operation === 'delete') && isTrustedServerCall(hookArgs.req)) {
      return
    }
    const user = hookArgs.req?.user
    const trusted =
      whitelistUsers !== undefined
        ? Boolean(await whitelistUsers({ user, doc: {}, collection }))
        : isPrivilegedUnlockUser({ user, collection })
    if (trusted) return

    if (badJoin !== undefined) throw await createDisallowedQueryError(badJoin.path, badJoin.kind)
    if (badWhere !== undefined) {
      throw await createDisallowedQueryError(badWhere, 'where')
    }
    if (badSort !== undefined) {
      throw await createDisallowedQueryError(badSort.replace(/^[-+]/, ''), 'sort')
    }
    throw await createDisallowedQueryError(badField ?? '', 'field')
  }
}
