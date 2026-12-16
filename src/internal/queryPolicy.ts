/**
 * Query policy for unprivileged readers of password-protected collections.
 *
 * An anonymous caller may only filter / sort / group on paths that carry no
 * locked content: `id`, `createdAt`, `updatedAt`, `_status`,
 * `passwordProtection.enabled`, plus the plugin's `publicFields`. Anything else
 * is rejected with a 400 error that names the path and never the value, so a
 * `where` clause can neither oracle locked plaintext nor silently change
 * meaning.
 */

/** Doc-level paths that are always safe (exact match). */
const EXACT_PUBLIC_PATHS: ReadonlySet<string> = new Set([
  'id',
  'createdAt',
  'updatedAt',
  '_status',
  'passwordProtection.enabled',
])

/** Version-wrapper paths that are safe (exact match, outside `version.`). */
const VERSION_META_PATHS: ReadonlySet<string> = new Set([
  'id',
  'parent',
  'latest',
  'createdAt',
  'updatedAt',
  'autosave',
])

/** Maximum characters of a user-supplied path echoed in an error message. */
const MAX_ECHOED_PATH = 120

/**
 * Canonical form of a where/sort path as Payload resolves it: a leading sort
 * marker is dropped and `__` is read as `.` (GraphQL spells nested paths
 * `group__field`, and Payload's query layer accepts it on every transport).
 *
 * @param path - Raw where key / sort token / distinct field.
 */
export function normalizeQueryPath(path: string): string {
  return path.replace(/^[-+]/, '').replace(/__/g, '.')
}

/** Inputs for {@link isPublicQueryPath}. */
export type QueryPathPolicy = {
  /** Plugin `publicFields` (top-level names). */
  publicFields: ReadonlySet<string>
  /**
   * `true` for countVersions (paths are version-wrapper paths). `'auto'` for
   * Payload's `read` hook operation, which is shared by find, findByID,
   * findVersions and findVersionByID: a path is accepted when it is public
   * either as a document path or as a version path.
   */
  versions: boolean | 'auto'
  /**
   * Top-level field names of the collection. In `'auto'` mode a name that is a
   * real field (e.g. a `parent` field) is only ever read as a document path.
   */
  fieldNames?: ReadonlySet<string>
}

/**
 * Normalises a user-supplied `publicFields` list into a set.
 *
 * @param publicFields - Top-level field names.
 */
export function toPublicFieldSet(publicFields: readonly string[] | undefined): ReadonlySet<string> {
  return new Set(publicFields ?? [])
}

/**
 * True when `p` (document-relative) is a public document path.
 *
 * @param p - Dotted path without sort marker / `version.` prefix.
 * @param publicFields - Plugin `publicFields`.
 */
function isPublicDocPath(p: string, publicFields: ReadonlySet<string>): boolean {
  if (EXACT_PUBLIC_PATHS.has(p)) {
    return true
  }
  const root = p.split('.')[0] ?? p
  return publicFields.has(root)
}

/**
 * True when an unprivileged reader may reference `path` in where/sort/distinct.
 * Version-wrapper paths are `parent`, `latest`, `autosave`, `id`, `createdAt`,
 * `updatedAt` and `version.<doc path>`.
 *
 * @param path - Dotted path (a leading `-` sort marker is ignored).
 * @param policy - Public fields, version mode and collection field names.
 */
export function isPublicQueryPath(path: string, policy: QueryPathPolicy): boolean {
  const p = normalizeQueryPath(path)
  if (p.length === 0 || p.split('.').some((s) => s.length === 0)) {
    return false
  }
  const names = policy.fieldNames
  const isRealField = (name: string): boolean => names !== undefined && names.has(name)
  const asVersion = (): boolean => {
    if (p.startsWith('version.')) {
      const inner = p.slice('version.'.length)
      return !isRealField('version') && isPublicDocPath(inner, policy.publicFields)
    }
    return VERSION_META_PATHS.has(p) && (!isRealField(p) || EXACT_PUBLIC_PATHS.has(p))
  }
  if (policy.versions === true) {
    return asVersion()
  }
  if (isPublicDocPath(p, policy.publicFields)) {
    return true
  }
  return policy.versions === 'auto' && asVersion()
}

/**
 * Returns the first where key (path) that fails `allowed`, or undefined.
 * Walks `and` / `or` (arrays or numeric-key objects) and `not`.
 *
 * @param where - Payload where clause.
 * @param allowed - Predicate over a field path.
 */
export function firstDisallowedWherePath(
  where: unknown,
  allowed: (path: string) => boolean,
): string | undefined {
  if (where === null || typeof where !== 'object') {
    return undefined
  }
  if (Array.isArray(where)) {
    for (const item of where) {
      const bad = firstDisallowedWherePath(item, allowed)
      if (bad !== undefined) return bad
    }
    return undefined
  }
  for (const [key, value] of Object.entries(where as Record<string, unknown>)) {
    if (key === 'and' || key === 'or' || key === 'not') {
      const children =
        value !== null && typeof value === 'object' && !Array.isArray(value) && key !== 'not'
          ? Object.values(value as Record<string, unknown>)
          : [value]
      for (const child of children) {
        const bad = firstDisallowedWherePath(child, allowed)
        if (bad !== undefined) return bad
      }
      continue
    }
    if (!allowed(key)) return key
  }
  return undefined
}

/**
 * Splits a Payload `sort` (comma string or array) into path tokens.
 *
 * @param sort - Raw sort value.
 */
export function sortTokens(sort: unknown): string[] {
  const tokens: string[] = []
  const collect = (v: unknown): void => {
    if (typeof v === 'string') {
      for (const part of v.split(',')) {
        const t = part.trim()
        if (t.length > 0) tokens.push(t)
      }
    } else if (Array.isArray(v)) {
      v.forEach(collect)
    }
  }
  collect(sort)
  return tokens
}

/**
 * Returns the first sort token whose path fails `allowed`, or undefined.
 *
 * @param sort - Raw sort value.
 * @param allowed - Predicate over a field path.
 */
export function firstDisallowedSortPath(
  sort: unknown,
  allowed: (path: string) => boolean,
): string | undefined {
  return sortTokens(sort).find((t) => !allowed(t))
}

/** Builds the (value-free) message for a rejected query path. */
export function disallowedQueryMessage(path: string, kind: 'where' | 'sort' | 'field'): string {
  const safe = path.length > MAX_ECHOED_PATH ? `${path.slice(0, MAX_ECHOED_PATH)}…` : path
  const what = kind === 'where' ? 'filtering on' : kind === 'sort' ? 'sorting by' : 'selecting distinct values of'
  return `Password-protected content: ${what} "${safe}" is not allowed. Only id, createdAt, updatedAt, _status, passwordProtection.enabled and the plugin's publicFields can be queried without access.`
}

/**
 * Creates the 400 error thrown for a disallowed public query path.
 * Uses Payload's `APIError` (public message, status 400).
 *
 * @param path - Offending path (never the compared value).
 * @param kind - Which query argument carried it.
 */
export async function createDisallowedQueryError(
  path: string,
  kind: 'where' | 'sort' | 'field',
): Promise<Error> {
  const { APIError } = await import('payload')
  return new APIError(disallowedQueryMessage(path, kind), 400, null, true)
}

/**
 * True for trusted server code calling the Local API without a user
 * (`req.payloadAPI === 'local'`, no `req.user`). Only used for write queries
 * (bulk update/delete `where`); reads never trust an anonymous Local API call.
 *
 * @param req - Payload request.
 */
export function isTrustedServerCall(req: unknown): boolean {
  if (req === null || typeof req !== 'object') return false
  const r = req as { payloadAPI?: unknown; user?: unknown }
  return r.payloadAPI === 'local' && (r.user === null || r.user === undefined)
}
