/**
 * Plugin-facing types for document password protection.
 * Re-exports shared contract types and adds structural config shapes
 * used by {@link documentPasswordPlugin}.
 */
export type {
  DocumentPasswordPluginOptions,
  PasswordProtectedStub,
  PasswordProtectionStored,
  UnlockClaims,
} from './contract.js'

/**
 * Portable request shape accepted by the plugin afterRead gate wrapper.
 * Intentionally structural so tests and non-Payload hosts can supply mocks.
 */
export type AfterReadRequest = {
  /** Optional Headers-like object (Web Headers or minimal mock). */
  headers?: {
    /** Returns a header value by name, or null when absent. */
    get?: (name: string) => string | null
  }
  /** Optional Payload-like container holding the HMAC secret. */
  payload?: {
    /** Signing/verification secret for unlock tokens. */
    secret?: string
  }
  /** Authenticated user (unknown shape; evaluated by whitelist). */
  user?: unknown
  /**
   * Payload request context. When
   * `documentPasswordInternal === true`, afterRead skips gating so the
   * unlock handler can verify the hash server-side. Clients cannot set this.
   */
  context?: Record<string, unknown>
}

/**
 * Arguments passed to the afterRead gate hook installed by the plugin.
 */
export type AfterReadGateArgs = {
  /** Document returned from storage. */
  doc: Record<string, unknown> & { id: string | number }
  /** Optional request carrying cookies, secret, and user. */
  req?: AfterReadRequest
}

/**
 * Minimal Payload-like config the plugin transforms.
 * Structural only — avoids a hard dependency on the Payload peer package.
 */
export type MinimalConfig = {
  /** Collections that may receive password-protection wiring. */
  collections?: Array<{
    /** Collection slug. */
    slug: string
    /** Field definitions. */
    fields?: unknown[]
    /** Collection hooks. */
    hooks?: {
      /** afterRead hooks (plugin appends a gate wrapper). */
      afterRead?: unknown[]
      /** Allow other hook keys without narrowing. */
      [k: string]: unknown
    }
    /** Custom endpoints. */
    endpoints?: unknown[]
    /** Allow additional collection keys. */
    [k: string]: unknown
  }>
  /** Top-level Payload secret used when req.payload.secret is absent. */
  secret?: string
  /** Allow additional config keys. */
  [k: string]: unknown
}

/**
 * Document shape returned by {@link BuildUnlockHandlerOptions.getDoc}.
 */
export type UnlockHandlerDoc = {
  /** Optional password-protection group on the loaded document. */
  passwordProtection?: {
    /** Whether protection is enabled. */
    enabled?: boolean
    /** Stored encoded hash, or null when unset. */
    hash?: string | null
    /** Password version bound into unlock tokens. */
    version?: number
  }
} | null

/**
 * Options for {@link buildUnlockHandler}.
 */
export type BuildUnlockHandlerOptions = {
  /**
   * Loads a document by id for unlock verification.
   * Injected so tests and hosts can supply storage without Payload.
   */
  getDoc: (id: string) => Promise<UnlockHandlerDoc> | UnlockHandlerDoc
  /** HMAC signing secret. */
  secret: string
  /** Collection slug bound into the unlock token. */
  collection: string
  /** Cookie name prefix. Defaults to `payload-pp`. */
  cookiePrefix?: string
  /** Unlock token lifetime in seconds. Defaults to 7200. */
  ttlSeconds?: number
  /** Origins allowed to unlock (CSRF). Empty skips enforcement. */
  trustedOrigins?: string[]
  /**
   * Shared rate limiter instance.
   * When omitted, the builder creates a default in-memory limiter.
   */
  rateLimiter?: import('./endpoints/unlock.js').RateLimiter
}

/**
 * Minimal unlock request shape accepted by handlers from {@link buildUnlockHandler}.
 */
export type UnlockHandlerRequest = {
  /** Document id when supplied directly. */
  id?: string
  /** Route params (Payload-style `/:id/unlock`). */
  routeParams?: { id?: string }
  /** JSON body with candidate password. */
  body?: { password?: unknown }
  /** Request headers for Origin / Referer checks. */
  headers?: import('./endpoints/unlock.js').OriginCheckRequest['headers']
}
