/**
 * Payload 3 custom endpoint handlers for unlock/lock.
 * Structural request typing — no hard dependency on the `payload` package.
 */
import {
  buildUnlockCookieOptions,
  formatClearUnlockSetCookieHeader,
  formatUnlockSetCookieHeader,
} from '../cookies/setCookie.js'
import {
  createUnlockToken,
  getUnlockCookieName,
  remainingTtlSeconds,
} from '../crypto/token.js'
import { readVerifiedShareClaims } from '../share/shareLink.js'
import {
  assertSameOrigin,
  createRateLimiter,
  handleLock,
  handleUnlockAttempt,
  type RateLimiter,
} from './unlock.js'

/**
 * Context key set only by this plugin's unlock handler when loading a doc
 * for password verification. afterRead must skip gating so the hash is
 * available server-side. Clients cannot set Payload `req.context`.
 */
export const DOCUMENT_PASSWORD_INTERNAL_CONTEXT = 'documentPasswordInternal' as const

/**
 * Minimal Payload-like request used by unlock/lock endpoint handlers.
 */
export type PayloadEndpointRequest = {
  /** Route params from `/:id/unlock`. */
  routeParams?: { id?: string | number }
  /** Optional query string (share redeem). */
  query?: Record<string, string | string[] | undefined> | URLSearchParams
  /** Optional URL for query parsing. */
  url?: string
  /** Optional parsed body. */
  body?: { password?: unknown } | unknown
  /** Web-style JSON body reader (Payload 3). */
  json?: () => Promise<unknown>
  /** Request headers (Web Headers, Headers-like, or plain map). */
  headers?:
    | Headers
    | { get: (name: string) => string | null }
    | Record<string, string | null | undefined>
  /** Payload Local API + secret. */
  payload?: {
    secret?: string
    /** Sanitized config (only `secret` is read, for share-link verification). */
    config?: { secret?: string }
    findByID?: (args: {
      collection: string
      id: string
      overrideAccess?: boolean
      showHiddenFields?: boolean
      context?: Record<string, unknown>
    }) => Promise<unknown>
  }
  /** Optional IP hints (when hosts attach them). */
  ip?: string
}

/**
 * Options for building collection-scoped unlock/lock endpoints.
 */
export type CreatePayloadUnlockEndpointsOptions = {
  /** Collection slug these endpoints belong to. */
  collection: string
  /** Cookie name prefix. */
  cookiePrefix: string
  /** Unlock token TTL in seconds. */
  tokenExpiration: number
  /** CSRF trusted origins. Empty rejects every unlock/lock request (fail closed). */
  trustedOrigins?: string[]
  /** Rate-limit window ms. */
  rateLimitWindowMs?: number
  /** Max attempts per window. */
  rateLimitMaxAttempts?: number
  /**
   * Optional shared rate limiter (tests / multi-endpoint sharing).
   * When omitted, a new in-memory limiter is created.
   */
  rateLimiter?: RateLimiter
  /** When true, adds GET `/:id/share/redeem`. */
  enableShareLinks?: boolean
  /**
   * Suggested share TTL for host mint code (`createShareLink` `ttlSeconds`).
   * Not read by redeem handlers — redeem uses the token’s own `exp`.
   */
  shareLinkExpiration?: number
}

/**
 * Payload custom endpoint descriptor with a real handler.
 */
export type PayloadUnlockEndpoint = {
  /** Path under the collection. */
  path: string
  /** HTTP method. */
  method: 'post' | 'get'
  /** Payload endpoint handler. */
  handler: (req: PayloadEndpointRequest) => Promise<Response>
}

/**
 * Reads the candidate password from body or JSON.
 *
 * @param req - Endpoint request.
 * @returns Password string, or empty when absent.
 */
async function readPassword(req: PayloadEndpointRequest): Promise<string> {
  const body = req.body
  if (body !== null && typeof body === 'object' && 'password' in body) {
    const password = (body as { password?: unknown }).password
    if (typeof password === 'string') {
      return password
    }
  }
  if (typeof req.json === 'function') {
    try {
      const data = await req.json()
      if (data !== null && typeof data === 'object' && 'password' in data) {
        const password = (data as { password?: unknown }).password
        if (typeof password === 'string') {
          return password
        }
      }
    } catch {
      return ''
    }
  }
  return ''
}

/**
 * Shared rate-limit bucket for all missing documents of a collection, so
 * limiter memory does not grow per probed id.
 *
 * @param collection - Collection slug.
 * @returns Stable rate bucket key.
 */
export function missingDocRateKey(collection: string): string {
  return `${collection}:__missing__`
}

/**
 * Document-scoped unlock rate-limit key.
 * Intentionally ignores X-Forwarded-For / X-Real-IP / req.ip (spoofable).
 * Pass the canonical `String(doc.id)` of the loaded document, never the raw
 * URL segment, so `0id` / `id.0` variants share one bucket.
 *
 * @param collection - Collection slug.
 * @param id - Canonical document id.
 * @returns Stable rate bucket key.
 */
export function unlockRateKey(collection: string, id: string): string {
  return `${collection}:${id}`
}

/**
 * Canonical id of a loaded document: `String(doc.id)`, or null when the
 * document has no usable id.
 *
 * @param doc - Document from findByID.
 * @returns Canonical id string or null.
 */
function canonicalId(doc: unknown): string | null {
  if (doc === null || typeof doc !== 'object') return null
  const raw = (doc as Record<string, unknown>)['id']
  if (typeof raw !== 'string' && typeof raw !== 'number') return null
  const id = String(raw)
  return id.length > 0 ? id : null
}

/**
 * Loads a document for unlock/lock/redeem with internal access.
 *
 * @param req - Endpoint request.
 * @param collection - Collection slug.
 * @param id - Raw requested id.
 * @returns The document, or null when missing / lookup failed.
 */
async function loadDoc(
  req: PayloadEndpointRequest,
  collection: string,
  id: string,
): Promise<unknown> {
  const findByID = req.payload?.findByID
  if (typeof findByID !== 'function') return null
  try {
    const doc = await findByID({
      collection,
      id,
      overrideAccess: true,
      showHiddenFields: true,
      context: { [DOCUMENT_PASSWORD_INTERNAL_CONTEXT]: true },
    })
    return doc !== null && typeof doc === 'object' ? doc : null
  } catch {
    return null
  }
}

/**
 * Reads passwordProtection fields from a loaded document.
 *
 * @param doc - Document from findByID.
 * @returns Normalized protection fields.
 */
function readProtection(doc: unknown): {
  enabled: boolean
  storedHash: string | null
  version: number
} {
  if (doc === null || typeof doc !== 'object') {
    return { enabled: false, storedHash: null, version: 0 }
  }
  const pp = (doc as Record<string, unknown>)['passwordProtection']
  if (pp === null || typeof pp !== 'object' || Array.isArray(pp)) {
    return { enabled: false, storedHash: null, version: 0 }
  }
  const group = pp as Record<string, unknown>
  const hash = group['hash']
  const versionRaw = group['version']
  return {
    enabled: group['enabled'] === true,
    storedHash: typeof hash === 'string' ? hash : null,
    version:
      typeof versionRaw === 'number' &&
      Number.isInteger(versionRaw) &&
      versionRaw >= 0
        ? versionRaw
        : 0,
  }
}

/**
 * Builds Payload-compatible POST `/:id/unlock` and `/:id/lock` endpoints.
 * Unlock sets HttpOnly Set-Cookie with the signed token (never the password).
 * Unlock JSON body is `{ ok: true }` only — no token, hash, or document.
 *
 * @param options - Collection binding and security options.
 * @returns Endpoint descriptors ready to append to a collection config.
 */
export function createPayloadUnlockEndpoints(
  options: CreatePayloadUnlockEndpointsOptions,
): PayloadUnlockEndpoint[] {
  const {
    collection,
    cookiePrefix,
    tokenExpiration,
    trustedOrigins = [],
  } = options
  const rateLimiter =
    options.rateLimiter ??
    createRateLimiter({
      windowMs: options.rateLimitWindowMs ?? 60_000,
      maxAttempts: options.rateLimitMaxAttempts ?? 5,
    })

  /** 403 for untrusted / missing Origin. */
  function forbiddenOrigin(): Response {
    return Response.json(
      { ok: false, error: 'Forbidden origin' },
      { status: 403 },
    )
  }

  /**
   * POST unlock handler.
   *
   * @param req - Payload request.
   * @returns JSON response; Set-Cookie on success.
   */
  async function unlockHandler(req: PayloadEndpointRequest): Promise<Response> {
    const rawId = String(req.routeParams?.id ?? '')
    const secret =
      typeof req.payload?.secret === 'string' ? req.payload.secret : ''
    // Empty trustedOrigins fails closed in every NODE_ENV.
    if (
      trustedOrigins.length === 0 ||
      !assertSameOrigin({ headers: req.headers ?? {} }, trustedOrigins)
    ) {
      return forbiddenOrigin()
    }
    const password = await readPassword(req)

    if (
      typeof req.payload?.findByID !== 'function' ||
      secret.length === 0 ||
      rawId.length === 0
    ) {
      return Response.json(
        { ok: false, error: 'Unlock unavailable' },
        { status: 400 },
      )
    }

    // Load first so the bucket and cookie use the canonical id. Missing docs
    // share one bucket per collection so limiter memory stays bounded.
    const doc = await loadDoc(req, collection, rawId)
    const canonical = canonicalId(doc)
    const id = canonical ?? rawId
    const { enabled, storedHash, version } = readProtection(doc)
    const result = await handleUnlockAttempt({
      password,
      storedHash,
      enabled,
      collection,
      id,
      version,
      secret,
      ttlSeconds: tokenExpiration,
      rateKey:
        canonical === null ? missingDocRateKey(collection) : unlockRateKey(collection, id),
      rateLimiter,
      originOk: true,
      cookiePrefix,
    })

    if (!result.ok) {
      const headers: Record<string, string> = {}
      if (result.retryAfterSeconds !== undefined) {
        headers['Retry-After'] = String(result.retryAfterSeconds)
      }
      return Response.json(
        { ok: false, error: result.error },
        { status: result.status, headers },
      )
    }

    // Cookie only — never echo token, password, hash, or document body.
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': result.setCookieHeader,
      },
    })
  }

  /**
   * POST lock handler — clears the scoped unlock cookie.
   * Same Origin / trustedOrigins rules as unlock (CSRF).
   *
   * @param req - Payload request.
   * @returns JSON response with clearing Set-Cookie.
   */
  async function lockHandler(req: PayloadEndpointRequest): Promise<Response> {
    const rawId = String(req.routeParams?.id ?? '')
    if (rawId.length === 0) {
      return Response.json(
        { ok: false, error: 'Lock unavailable' },
        { status: 400 },
      )
    }
    if (
      trustedOrigins.length === 0 ||
      !assertSameOrigin({ headers: req.headers ?? {} }, trustedOrigins)
    ) {
      return forbiddenOrigin()
    }
    // Clear the cookie named for the canonical id when the doc resolves.
    const id = canonicalId(await loadDoc(req, collection, rawId)) ?? rawId
    const { cookieName } = handleLock({ collection, id, cookiePrefix })
    const clearHeader = formatClearUnlockSetCookieHeader(cookieName)
    return new Response(JSON.stringify({ ok: true, locked: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': clearHeader,
      },
    })
  }

  /**
   * Reads `token` from query / URL.
   *
   * @param req - Endpoint request.
   */
  function readShareToken(req: PayloadEndpointRequest): string {
    const q = req.query
    if (q instanceof URLSearchParams) {
      return q.get('token') ?? ''
    }
    if (q !== null && typeof q === 'object') {
      const raw = (q as Record<string, unknown>)['token']
      if (typeof raw === 'string') return raw
      if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0]
    }
    if (typeof req.url === 'string' && req.url.length > 0) {
      try {
        const u = new URL(req.url, 'http://local.invalid')
        return u.searchParams.get('token') ?? ''
      } catch {
        return ''
      }
    }
    return ''
  }

  /**
   * GET share redeem — verifies share token and sets unlock cookie.
   *
   * @param req - Payload request with `?token=`.
   */
  async function shareRedeemHandler(
    req: PayloadEndpointRequest,
  ): Promise<Response> {
    const rawId = String(req.routeParams?.id ?? '')
    const secret =
      typeof req.payload?.secret === 'string' ? req.payload.secret : ''
    const token = readShareToken(req)
    if (
      typeof req.payload?.findByID !== 'function' ||
      secret.length === 0 ||
      rawId.length === 0 ||
      token.length === 0
    ) {
      return Response.json(
        { ok: false, error: 'Share link unavailable' },
        { status: 400 },
      )
    }
    const invalid = (): Response =>
      Response.json(
        { ok: false, error: 'Share link invalid' },
        { status: 401 },
      )

    const doc = await loadDoc(req, collection, rawId)
    const id = canonicalId(doc)
    if (id === null) return invalid()
    const { enabled, version } = readProtection(doc)
    if (!enabled) return invalid()
    // Only `typ:'share'` tokens redeem; unlock cookies are rejected here.
    // Share links are signed with `payload.secret` (the runtime secret Payload
    // derives from `config.secret`) — the same key used for unlock cookies.
    const claims = readVerifiedShareClaims(token, secret, { collection, id, version })
    if (claims === null) return invalid()

    // Fresh unlock token (typ:'unlock') expiring exactly when the share link does.
    const now = Math.floor(Date.now() / 1000)
    const ttlSeconds = remainingTtlSeconds(claims.exp, Number.POSITIVE_INFINITY, now)
    if (ttlSeconds <= 0) return invalid()
    const unlockToken = createUnlockToken(
      { collection, id, version },
      secret,
      ttlSeconds,
      now,
    )
    const cookieName = getUnlockCookieName(cookiePrefix, collection, id)
    const setCookieHeader = formatUnlockSetCookieHeader(
      cookieName,
      unlockToken,
      buildUnlockCookieOptions({ ttlSeconds }),
    )
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': setCookieHeader,
      },
    })
  }

  /** @type {PayloadUnlockEndpoint[]} */
  const endpoints: PayloadUnlockEndpoint[] = [
    { path: '/:id/unlock', method: 'post', handler: unlockHandler },
    { path: '/:id/lock', method: 'post', handler: lockHandler },
  ]
  if (options.enableShareLinks === true) {
    endpoints.push({
      path: '/:id/share/redeem',
      method: 'get',
      handler: shareRedeemHandler,
    })
  }
  return endpoints
}
