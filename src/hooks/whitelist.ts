/**
 * Whitelist helpers for who may read locked documents without an unlock cookie.
 *
 * Default policy is capability-based — never `Boolean(user)`.
 */

/**
 * Arguments passed to whitelist predicates.
 */
export type WhitelistUsersArgs = {
  /** Request / Local API user (unknown shape). */
  user: unknown
  /** Document being gated. */
  doc: Record<string, unknown>
  /** Collection slug (when known). */
  collection?: string
}

/**
 * Arguments accepted by {@link isPrivilegedUnlockUser}. Only `user` is
 * required, so `isPrivilegedUnlockUser({ user: req.user })` type-checks.
 */
export type PrivilegedUnlockUserArgs = {
  /** Request / Local API user (unknown shape). */
  user: unknown
  /** Document under consideration (ignored by the default policy). */
  doc?: Record<string, unknown> | undefined
  /** Collection slug (ignored by the default policy). */
  collection?: string | undefined
  /** Originating request (ignored by the default policy). */
  req?: unknown
}

/**
 * Returns true for users with explicit update/admin capability.
 *
 * Recognizes common Payload shapes:
 * - `user.canUpdate === true`
 * - `user.role === 'admin' | 'super-admin'`
 * - `user.roles` includes `'admin'` or `'super-admin'`
 * - `user.collection === 'users'` (default Payload auth / admin panel user)
 *
 * A random authenticated identity such as `{ id: 'x' }` (no `collection`) is
 * **not** whitelisted — that blocks the old `Boolean(user)` footgun.
 *
 * If your **public** site also authenticates against `users`, pass a stricter
 * `whitelistUsers` option so customers are not treated as editors.
 *
 * @param args - User and document under consideration.
 * @returns True only for privileged unlock users.
 */
export function isPrivilegedUnlockUser(args: PrivilegedUnlockUserArgs): boolean {
  const { user } = args
  if (user === null || typeof user !== 'object') {
    return false
  }
  const record = user as Record<string, unknown>
  if (record['canUpdate'] === true) {
    return true
  }
  if (record['role'] === 'admin' || record['role'] === 'super-admin') {
    return true
  }
  const roles = record['roles']
  if (Array.isArray(roles)) {
    if (roles.includes('admin') || roles.includes('super-admin')) {
      return true
    }
  }
  // Payload admin panel users are usually `{ id, email, collection: 'users' }`.
  if (record['collection'] === 'users' && record['id'] != null) {
    return true
  }
  return false
}

/**
 * Builds a whitelist that accepts the default privileged check **or** a host predicate.
 *
 * Use this to wrap collection `access.update` (or similar) without weakening the default.
 *
 * @param predicate - Host-specific access check.
 * @returns Async whitelist function for `documentPasswordPlugin({ whitelistUsers })`.
 */
export function createWhitelistUsers(
  predicate: (args: WhitelistUsersArgs) => boolean | Promise<boolean>,
): (args: WhitelistUsersArgs) => Promise<boolean> {
  if (typeof predicate !== 'function') {
    throw new TypeError('createWhitelistUsers: predicate must be a function')
  }

  /**
   * @param args - User and document.
   * @returns True when default privilege or the host predicate allows.
   */
  return async function whitelistUsers(args: WhitelistUsersArgs): Promise<boolean> {
    if (isPrivilegedUnlockUser(args)) {
      return true
    }
    return Boolean(await predicate(args))
  }
}
