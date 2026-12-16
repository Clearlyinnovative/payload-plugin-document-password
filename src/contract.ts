/**
 * Shared contracts for the document password plugin.
 * Leaves implement these modules; do not weaken security semantics.
 */
import type { RateLimiter } from './rateLimit/types.js'

/**
 * Stored password protection group on a document.
 */
export type PasswordProtectionStored = {
  /** When true, public reads require a valid unlock proof. */
  enabled: boolean
  /**
   * Encoded password hash. Never expose via API field access.
   * Format is owned by the hash module (versioned scheme prefix).
   */
  hash: string | null
  /**
   * Monotonic version bumped whenever the password changes.
   * Included in unlock tokens so rotation invalidates old cookies.
   */
  version: number
}

/**
 * Claims embedded in a signed unlock token/cookie value.
 */
export type UnlockClaims = {
  /** Collection slug the unlock applies to. */
  collection: string
  /** Document id the unlock applies to. */
  id: string
  /** Password version at unlock time. */
  version: number
  /** Unix epoch seconds expiration. */
  exp: number
}

/**
 * Redacted public stub returned when a document is locked.
 * May include other top-level keys set to empty strings (GraphQL-required fields).
 */
export type PasswordProtectedStub = {
  id: string | number
  passwordProtected: true
  /** Redacted string fields use `''`; other keys may appear for schema compatibility. */
  [key: string]: unknown
}

/**
 * Plugin configuration options.
 */
export type DocumentPasswordPluginOptions = {
  /** Collection slugs that receive password-protection fields and hooks. */
  collections: string[]
  /**
   * Unlock cookie / token lifetime in seconds. Must be a positive integer no
   * greater than `MAX_TOKEN_TTL_SECONDS` (30 days). Default 7200.
   */
  tokenExpiration?: number
  /** Cookie name prefix. Default `payload-pp`. */
  cookiePrefix?: string
  /**
   * Origins allowed to call unlock (CSRF), e.g. `['https://www.example.com']`.
   * Required: with an empty list every unlock/lock request is rejected with 403,
   * so the plugin logs a `console.warn` at init when it is empty, and in
   * production (`NODE_ENV=production`) init throws.
   */
  trustedOrigins: string[]
  /**
   * Users who may read locked documents without unlock.
   * Default: admin role / canUpdate (not every authenticated user).
   */
  whitelistUsers?: (args: {
    user: unknown
    doc: Record<string, unknown>
    collection: string
  }) => boolean | Promise<boolean>
  /**
   * Top-level string field names to encrypt at rest when protection is enabled.
   * Decrypted only for unlocked / whitelisted reads.
   */
  encryptFields?: string[]
  /**
   * Top-level field names that anonymous readers may filter (`where`), sort and
   * group on, and that stay **unredacted on locked-document stubs**
   * (e.g. `['slug']` for slug lookups). Their values are therefore public even
   * for locked documents. Every other `where` / `sort` / `distinct` path used by
   * an unprivileged reader is rejected with a 400 error. A field may not appear
   * in both `publicFields` and `encryptFields`. Default: none.
   */
  publicFields?: string[]
  /**
   * Shared rate limiter (e.g. Redis). Defaults to in-memory (single process).
   */
  rateLimiter?: RateLimiter
  /**
   * When true, injects share/redeem endpoints for time-boxed preview links.
   * Default false.
   */
  enableShareLinks?: boolean
  /**
   * Suggested TTL (seconds) for host mint code when calling `createShareLink`.
   * Must be a positive integer no greater than `MAX_TOKEN_TTL_SECONDS`.
   * Not read at runtime by the plugin — pass the same value as `ttlSeconds`.
   * Common default: `3600`.
   */
  shareLinkExpiration?: number
}
