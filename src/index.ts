/**
 * Payload document password-protection plugin entry.
 * Transforms a Payload-like config to inject fields, afterRead gating, and
 * unlock/lock endpoint descriptors into opted-in collections.
 */
import type { Plugin } from 'payload'
import type { DocumentPasswordPluginOptions } from './contract.js'
import {
  createPayloadUnlockEndpoints,
  DOCUMENT_PASSWORD_INTERNAL_CONTEXT,
} from './endpoints/payloadHandlers.js'
import {
  assertSameOrigin,
  createRateLimiter,
  createUnlockEndpoints,
  handleLock,
  handleUnlockAttempt,
  type UnlockFailure,
  type UnlockSuccess,
} from './endpoints/unlock.js'
import { createPasswordProtectionFields } from './fields/passwordProtectionFields.js'
import {
  buildUnlockCookieOptions,
  formatClearUnlockSetCookieHeader,
  formatUnlockSetCookieHeader,
} from './cookies/setCookie.js'
import {
  DEFAULT_COOKIE_PREFIX,
  defaultWhitelistUsers,
  gateDocumentAfterRead,
  gateDocumentsAfterRead,
  gateDocumentTree,
} from './hooks/afterReadGate.js'
import {
  createBeforeOperationGateHook,
  markResponsePrivate,
  stripPasswordProtectionIfNotSelected,
} from './hooks/beforeOperationGate.js'
import {
  DOCUMENT_PASSWORD_CONFIG_KEY,
  type ResolvedDocumentPasswordOptions,
  type StubField,
} from './internal/resolvedOptions.js'
import { collectRequiredStubFields, collectTopLevelFieldNames } from './internal/stubFields.js'
import {
  createJoinGuard,
  createProtectedPathResolver,
  createRelationalQueryGuardHook,
} from './hooks/relationalQueryGuard.js'
import { MAX_TOKEN_TTL_SECONDS } from './crypto/token.js'
import { createEncryptBeforeChangeHook } from './hooks/encryptBeforeChange.js'
import type {
  AfterReadGateArgs,
  AfterReadRequest,
  BuildUnlockHandlerOptions,
  MinimalConfig,
  UnlockHandlerRequest,
} from './types.js'

/** Default unlock token lifetime in seconds (2 hours). */
export const DEFAULT_TOKEN_EXPIRATION = 7200 as const

/**
 * Resolves the Cookie header from a portable afterRead request.
 *
 * @param req - Optional request mock / Payload req.
 * @returns Cookie header string, or null when absent.
 */
function readCookieHeader(req: AfterReadRequest | undefined): string | null {
  if (req === undefined || req.headers === undefined) {
    return null
  }
  const getter = req.headers.get
  if (typeof getter !== 'function') {
    return null
  }
  const value = getter.call(req.headers, 'cookie')
  return typeof value === 'string' && value.length > 0 ? value : null
}

/**
 * Resolves the HMAC secret from the request or config fallback.
 *
 * @param req - Optional request carrying payload.secret.
 * @param configSecret - Top-level config secret fallback.
 * @returns Non-empty secret string, or empty string when unavailable.
 */
function resolveSecret(
  req: AfterReadRequest | undefined,
  configSecret: string | undefined,
): string {
  const fromReq = req?.payload?.secret
  if (typeof fromReq === 'string' && fromReq.length > 0) {
    return fromReq
  }
  if (typeof configSecret === 'string' && configSecret.length > 0) {
    return configSecret
  }
  return ''
}

/**
 * Builds an afterRead hook that gates locked documents via
 * {@link gateDocumentAfterRead}. Does not auto-bypass for missing users or
 * Local API — whitelist only via options.whitelistUsers or
 * {@link defaultWhitelistUsers}.
 *
 * @param args - Collection binding and plugin options.
 * @returns Async afterRead hook function.
 */
export function createAfterReadGateHook(args: {
  /** Collection slug. */
  collection: string
  /** Cookie name prefix. */
  cookiePrefix: string
  /** Fallback secret from config.secret. */
  configSecret?: string
  /** Optional custom whitelist (may be async). */
  whitelistUsers?: DocumentPasswordPluginOptions['whitelistUsers']
  /** Fields encrypted at rest. */
  encryptFields?: string[]
  /** Fields kept unredacted on locked stubs (plugin `publicFields`). */
  publicFields?: readonly string[]
  /** Required fields a stub must carry as empty values, keyed by collection. */
  requiredStubFields?: Readonly<Record<string, readonly StubField[]>>
}): (hookArgs: AfterReadGateArgs) => Promise<Record<string, unknown>> {
  const { collection, cookiePrefix, configSecret, whitelistUsers, encryptFields } =
    args
  const stubArgs = {
    ...(args.publicFields !== undefined && args.publicFields.length > 0
      ? { publicFields: args.publicFields }
      : {}),
    ...(args.requiredStubFields !== undefined
      ? { requiredStubFields: args.requiredStubFields }
      : {}),
  }

  /**
   * Payload-compatible afterRead hook that stubs locked docs.
   *
   * @param hookArgs - Document and optional request.
   * @returns Full sanitized doc or password-protected stub.
   */
  return async function afterReadGateHook(
    hookArgs: AfterReadGateArgs,
  ): Promise<Record<string, unknown>> {
    const { doc, req } = hookArgs
    // Unlock handler loads the doc with this context to read the hash.
    // Never set from clients — Payload context is server-only.
    if (req?.context?.[DOCUMENT_PASSWORD_INTERNAL_CONTEXT] === true) {
      return doc
    }
    // The response now depends on the unlock cookie / user — including when this
    // gate runs for a protected doc populated from another collection or global.
    markResponsePrivate(req)
    // Version reads pass the inner `version` object (no `id`): gate it as a
    // version snapshot (never unlockable by cookie).
    const isVersion = !('id' in doc)
    const cookieHeader = readCookieHeader(req)
    const secret = resolveSecret(req, configSecret)
    const user = req?.user
    const encrypt =
      encryptFields !== undefined && encryptFields.length > 0
        ? { encryptFields }
        : {}

    /** @type {Record<string, unknown>} */
    let gated: Record<string, unknown>
    if (whitelistUsers !== undefined) {
      const allowed = await whitelistUsers({ user, doc, collection })
      gated = gateDocumentTree({
        doc,
        collection,
        secret,
        cookieHeader,
        cookiePrefix,
        user,
        // Pre-evaluated so async plugin whitelist works with the sync gate.
        whitelistUsers: () => allowed,
        ...encrypt,
        ...stubArgs,
        ...(isVersion ? { isVersion } : {}),
      })
    } else {
      gated = gateDocumentTree({
        doc,
        collection,
        secret,
        cookieHeader,
        cookiePrefix,
        user,
        whitelistUsers: defaultWhitelistUsers,
        ...encrypt,
        ...stubArgs,
        ...(isVersion ? { isVersion } : {}),
      })
    }
    // Select omitted passwordProtection — strip after gate (see beforeOperation).
    return stripPasswordProtectionIfNotSelected(gated, req?.context)
  }
}

/**
 * Builds a pure unlock handler that loads a doc via `getDoc` and calls
 * {@link handleUnlockAttempt}. Used by tests and by hosts that wire real
 * Payload endpoints around these descriptors.
 *
 * @param options - Doc loader, secret, collection, and optional CSRF/rate settings.
 * @returns Async handler returning unlock success or failure.
 */
export function buildUnlockHandler(
  options: BuildUnlockHandlerOptions,
): (req: UnlockHandlerRequest) => Promise<UnlockSuccess | UnlockFailure> {
  const cookiePrefix = options.cookiePrefix ?? DEFAULT_COOKIE_PREFIX
  const ttlSeconds = options.ttlSeconds ?? DEFAULT_TOKEN_EXPIRATION
  const trustedOrigins = options.trustedOrigins ?? []
  const rateLimiter =
    options.rateLimiter ??
    createRateLimiter({ windowMs: 60_000, maxAttempts: 5 })

  /**
   * Pure unlock attempt handler.
   *
   * @param req - Portable unlock request (id, body.password, headers).
   * @returns Unlock success with token, or failure status + error.
   */
  return async function unlockHandler(
    req: UnlockHandlerRequest,
  ): Promise<UnlockSuccess | UnlockFailure> {
    const id = String(req.id ?? req.routeParams?.id ?? '')
    const rawPassword = req.body?.password
    const password = typeof rawPassword === 'string' ? rawPassword : ''
    const headers = req.headers ?? {}
    const originOk = assertSameOrigin({ headers }, trustedOrigins)
    const doc = await options.getDoc(id)
    const pp = doc?.passwordProtection
    const storedHash =
      typeof pp?.hash === 'string' ? pp.hash : pp?.hash === null ? null : null
    const enabled = pp?.enabled === true
    const version =
      typeof pp?.version === 'number' && Number.isInteger(pp.version) && pp.version >= 0
        ? pp.version
        : 0

    // Rate limit is document-scoped only — never XFF / X-Real-IP (spoofable).
    return handleUnlockAttempt({
      password,
      storedHash,
      enabled,
      collection: options.collection,
      id,
      version,
      secret: options.secret,
      ttlSeconds,
      rateKey: `${options.collection}:${id}`,
      rateLimiter,
      originOk,
      cookiePrefix,
    })
  }
}

/**
 * Builds a pure lock handler that returns the cookie name to clear.
 *
 * @param args - Collection, cookie prefix.
 * @returns Handler that resolves the scoped unlock cookie to clear.
 */
export function buildLockHandler(args: {
  /** Collection slug. */
  collection: string
  /** Cookie name prefix. */
  cookiePrefix?: string
}): (req: UnlockHandlerRequest) => { cookieName: string; clear: true } {
  const cookiePrefix = args.cookiePrefix ?? DEFAULT_COOKIE_PREFIX

  /**
   * Pure lock handler.
   *
   * @param req - Request carrying the document id.
   * @returns Cookie clear instruction from {@link handleLock}.
   */
  return function lockHandler(req: UnlockHandlerRequest): {
    cookieName: string
    clear: true
  } {
    const id = String(req.id ?? req.routeParams?.id ?? '')
    return handleLock({
      collection: args.collection,
      id,
      cookiePrefix,
    })
  }
}

/**
 * Validates a TTL option: a positive integer number of seconds no greater than
 * {@link MAX_TOKEN_TTL_SECONDS}.
 *
 * @param name - Option name for the error message.
 * @param value - Candidate value.
 */
function assertPositiveIntegerTtl(name: string, value: unknown): void {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value <= 0 ||
    value > MAX_TOKEN_TTL_SECONDS
  ) {
    throw new Error(
      `documentPasswordPlugin: ${name} must be a positive integer number of seconds no greater than ${MAX_TOKEN_TTL_SECONDS}`,
    )
  }
}

/**
 * Validates `publicFields`: non-empty top-level names, never the protection
 * group, never an encrypted field (an encrypted value on a stub would be
 * ciphertext, and "public" contradicts "encrypted").
 *
 * @param publicFields - Raw option value.
 * @param encryptFields - Fields encrypted at rest.
 * @returns Deduplicated list.
 */
function validatePublicFields(
  publicFields: unknown,
  encryptFields: readonly string[],
): string[] {
  if (publicFields === undefined) return []
  if (
    !Array.isArray(publicFields) ||
    publicFields.some((f) => typeof f !== 'string' || f.length === 0 || f.includes('.'))
  ) {
    throw new Error(
      'documentPasswordPlugin: publicFields must be an array of top-level field names (no dots)',
    )
  }
  for (const f of publicFields as string[]) {
    if (f === 'passwordProtection' || f === 'passwordProtected') {
      throw new Error(`documentPasswordPlugin: publicFields must not include "${f}"`)
    }
    if (encryptFields.includes(f)) {
      throw new Error(
        `documentPasswordPlugin: "${f}" is in both publicFields and encryptFields — a field cannot be public and encrypted`,
      )
    }
  }
  return [...new Set(publicFields as string[])]
}

/**
 * Creates a Payload-compatible plugin that injects password-protection fields,
 * an afterRead gate, and unlock/lock endpoint descriptors into each collection
 * listed in `options.collections`. Other collections are left untouched.
 *
 * Security defaults:
 * - cookiePrefix: `payload-pp`
 * - tokenExpiration: 7200 seconds
 * - no auto-bypass when user is missing or Local API is used
 * - whitelist via `options.whitelistUsers` or {@link defaultWhitelistUsers}
 *
 * @param options - Plugin options (required collection slugs).
 * @returns Payload {@link Plugin} (config transform).
 */
export function documentPasswordPlugin(
  options: DocumentPasswordPluginOptions,
): Plugin {
  if (!Array.isArray(options.collections) || options.collections.length === 0) {
    throw new Error('documentPasswordPlugin: collections must be a non-empty array')
  }

  // Production: trustedOrigins required at plugin init (fail closed).
  if (process.env['NODE_ENV'] === 'production') {
    const origins = options.trustedOrigins
    if (!Array.isArray(origins) || origins.length === 0) {
      throw new Error(
        'documentPasswordPlugin: trustedOrigins is required in production',
      )
    }
  }

  const cookiePrefix = options.cookiePrefix ?? DEFAULT_COOKIE_PREFIX
  const tokenExpiration = options.tokenExpiration ?? DEFAULT_TOKEN_EXPIRATION
  assertPositiveIntegerTtl('tokenExpiration', tokenExpiration)
  if (options.shareLinkExpiration !== undefined) {
    assertPositiveIntegerTtl('shareLinkExpiration', options.shareLinkExpiration)
  }
  if (!Array.isArray(options.trustedOrigins) || options.trustedOrigins.length === 0) {
    console.warn(
      'documentPasswordPlugin: trustedOrigins is empty — every unlock/lock request will be rejected with 403. ' +
        "Set trustedOrigins to the origins that may unlock, e.g. ['https://www.example.com'].",
    )
  }
  const optedIn = new Set(options.collections)
  const encryptFields = options.encryptFields ?? []
  const publicFields = validatePublicFields(options.publicFields, encryptFields)

  /**
   * Applies password-protection wiring to a Payload-like config.
   *
   * @param incomingConfig - Config to transform (not mutated).
   * @returns New config with opted-in collections updated.
   */
  function applyDocumentPasswordPlugin(
    incomingConfig: MinimalConfig,
  ): MinimalConfig {
    const collections = incomingConfig.collections
    if (!Array.isArray(collections)) {
      const first = [...optedIn][0]
      throw new Error(`documentPasswordPlugin: unknown collection "${String(first)}"`)
    }
    const knownSlugs = new Set(collections.map((c) => c.slug))
    for (const slug of optedIn) {
      if (!knownSlugs.has(slug)) {
        throw new Error(`documentPasswordPlugin: unknown collection "${slug}"`)
      }
    }

    // Collections that are not protected can still query *through* a
    // relationship into a protected one; guard those paths too.
    const resolveProtectedPath = createProtectedPathResolver(collections, optedIn, publicFields)
    const joinGuard = createJoinGuard(collections, optedIn, publicFields, resolveProtectedPath)
    const requiredStubFields: Record<string, StubField[]> = {}
    for (const c of collections) {
      if (optedIn.has(c.slug)) {
        requiredStubFields[c.slug] = collectRequiredStubFields(c.fields, publicFields)
      }
    }

    const nextCollections = collections.map((collection) => {
      if (!optedIn.has(collection.slug)) {
        const hooks = collection.hooks ?? {}
        return {
          ...collection,
          hooks: {
            ...hooks,
            beforeOperation: [
              ...(Array.isArray(hooks.beforeOperation) ? hooks.beforeOperation : []),
              createRelationalQueryGuardHook({
                collection: collection.slug,
                resolve: resolveProtectedPath,
                joinGuard,
                ...(options.whitelistUsers !== undefined ? { whitelistUsers: options.whitelistUsers } : {}),
              }) as never,
            ],
          },
        }
      }

      const existingFields = Array.isArray(collection.fields)
        ? collection.fields
        : []
      const existingHooks =
        collection.hooks !== undefined &&
        typeof collection.hooks === 'object' &&
        collection.hooks !== null
          ? { ...collection.hooks }
          : {}
      const existingAfterRead = Array.isArray(existingHooks.afterRead)
        ? existingHooks.afterRead
        : []
      const existingBeforeOperation = Array.isArray(existingHooks.beforeOperation)
        ? existingHooks.beforeOperation
        : []
      const existingBeforeChange = Array.isArray(existingHooks.beforeChange)
        ? existingHooks.beforeChange
        : []
      const existingEndpoints = Array.isArray(collection.endpoints)
        ? collection.endpoints
        : []

      const afterReadHook = createAfterReadGateHook({
        collection: collection.slug,
        cookiePrefix,
        ...(typeof incomingConfig.secret === 'string'
          ? { configSecret: incomingConfig.secret }
          : {}),
        ...(options.whitelistUsers !== undefined
          ? { whitelistUsers: options.whitelistUsers }
          : {}),
        ...(encryptFields.length > 0 ? { encryptFields } : {}),
        ...(publicFields.length > 0 ? { publicFields } : {}),
        requiredStubFields,
      })

      const beforeOperationHook = createBeforeOperationGateHook({
        collection: collection.slug,
        publicFields,
        resolveRemote: resolveProtectedPath,
        joinGuard,
        fieldNames: collectTopLevelFieldNames(collection.fields),
        ...(options.whitelistUsers !== undefined
          ? { whitelistUsers: options.whitelistUsers }
          : {}),
      })

      const collectionEndpoints = createPayloadUnlockEndpoints({
        collection: collection.slug,
        cookiePrefix,
        tokenExpiration,
        ...(options.trustedOrigins !== undefined
          ? { trustedOrigins: options.trustedOrigins }
          : {}),
        ...(options.rateLimiter !== undefined
          ? { rateLimiter: options.rateLimiter }
          : {}),
        ...(options.enableShareLinks === true
          ? { enableShareLinks: true }
          : {}),
        ...(options.shareLinkExpiration !== undefined
          ? { shareLinkExpiration: options.shareLinkExpiration }
          : {}),
      })

      const hooks: Record<string, unknown> = {
        ...existingHooks,
        beforeOperation: [...existingBeforeOperation, beforeOperationHook],
        afterRead: [...existingAfterRead, afterReadHook],
      }
      if (encryptFields.length > 0) {
        hooks.beforeChange = [
          ...existingBeforeChange,
          createEncryptBeforeChangeHook({
            encryptFields,
            ...(typeof incomingConfig.secret === 'string'
              ? { configSecret: incomingConfig.secret }
              : {}),
          }),
        ]
      }

      return {
        ...collection,
        fields: [...existingFields, ...createPasswordProtectionFields(
          options.whitelistUsers !== undefined ? { whitelistUsers: options.whitelistUsers } : {},
        )],
        hooks,
        endpoints: [...existingEndpoints, ...collectionEndpoints],
      }
    })

    // Store resolved options so helpers that only see `payload` apply the same
    // policy (decryption, configured whitelist, cookie prefix, publicFields).
    const resolved: ResolvedDocumentPasswordOptions = {
      collections: [...optedIn],
      cookiePrefix,
      encryptFields,
      publicFields,
      requiredStubFields,
      configSecret: typeof incomingConfig.secret === 'string' ? incomingConfig.secret : undefined,
      whitelistUsers: options.whitelistUsers,
    }
    return {
      ...incomingConfig,
      custom: { ...(incomingConfig.custom ?? {}), [DOCUMENT_PASSWORD_CONFIG_KEY]: resolved },
      collections: nextCollections,
    }
  }

  // Cast: MinimalConfig is structural; Payload Plugin expects Config.
  return applyDocumentPasswordPlugin as unknown as Plugin
}

// --- Named helper re-exports for consumers ---

export {
  HASH_SCHEME_PREFIX,
  hashPassword,
  isHashedSecret,
  verifyPassword,
} from './crypto/hash.js'
export {
  MAX_TOKEN_TTL_SECONDS,
  createUnlockToken,
  getUnlockCookieName,
  parseUnlockToken,
  readVerifiedUnlockClaims,
  remainingTtlSeconds,
  verifyUnlockToken,
} from './crypto/token.js'
export {
  assertSameOrigin,
  createRateLimiter,
  createUnlockEndpoints,
  handleLock,
  handleUnlockAttempt,
} from './endpoints/unlock.js'
export {
  createPayloadUnlockEndpoints,
  DOCUMENT_PASSWORD_INTERNAL_CONTEXT,
} from './endpoints/payloadHandlers.js'
export type {
  CreatePayloadUnlockEndpointsOptions,
  PayloadEndpointRequest,
  PayloadUnlockEndpoint,
} from './endpoints/payloadHandlers.js'
export {
  applyPasswordWrite,
  canReadHashField,
  createPasswordProtectionFields,
} from './fields/passwordProtectionFields.js'
export {
  buildUnlockCookieOptions,
  formatClearUnlockSetCookieHeader,
  formatUnlockSetCookieHeader,
} from './cookies/setCookie.js'
export { getPasswordGatedDoc } from './helpers/getPasswordGatedDoc.js'
export {
  findPasswordGated,
  findPasswordGatedByID,
} from './helpers/findPasswordGated.js'
export {
  DEFAULT_COOKIE_PREFIX,
  defaultWhitelistUsers,
  gateDocumentAfterRead,
  gateDocumentsAfterRead,
  gateDocumentTree,
  hasValidUnlock,
} from './hooks/afterReadGate.js'
export {
  createWhitelistUsers,
  isPrivilegedUnlockUser,
} from './hooks/whitelist.js'
export type { PrivilegedUnlockUserArgs } from './hooks/whitelist.js'
export {
  createMemoryRateLimiter,
} from './rateLimit/memory.js'
export { createRedisRateLimiter } from './rateLimit/redis.js'
export type { RateLimiter, RedisLike } from './rateLimit/types.js'
export {
  createShareLink,
  verifyShareToken,
} from './share/shareLink.js'
export {
  decryptDocumentFields,
  decryptFieldValue,
  encryptDocumentFields,
  encryptFieldValue,
  isEncryptedFieldValue,
  FIELD_CRYPTO_PREFIX,
} from './crypto/fieldCrypto.js'

export type {
  AfterReadGateArgs,
  AfterReadRequest,
  BuildUnlockHandlerOptions,
  DocumentPasswordPluginOptions,
  MinimalConfig,
  PasswordProtectedStub,
  PasswordProtectionStored,
  UnlockClaims,
  UnlockHandlerDoc,
  UnlockHandlerRequest,
} from './types.js'
