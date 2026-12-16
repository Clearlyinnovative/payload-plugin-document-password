import { describe, expect, it } from 'vitest'
import { hashPassword } from '../../src/crypto/hash.js'
import { getUnlockCookieName, verifyUnlockToken } from '../../src/crypto/token.js'
import {
  assertSameOrigin,
  createRateLimiter,
  createUnlockEndpoints,
  handleLock,
  handleUnlockAttempt,
} from '../../src/endpoints/unlock.js'

const SECRET = 'test-endpoint-hmac-secret'
const COOKIE_PREFIX = 'payload-pp'
const COLLECTION = 'posts'
const DOC_ID = 'doc-7'
const VERSION = 2
const TTL_SECONDS = 3600

/**
 * Builds a shared rate limiter and base unlock args for focused assertions.
 *
 * @param overrides - Partial unlock args to merge over defaults.
 */
async function baseUnlockArgs(
  overrides: Partial<Parameters<typeof handleUnlockAttempt>[0]> & {
    password?: string
    storedPassword?: string
  } = {},
): Promise<Parameters<typeof handleUnlockAttempt>[0]> {
  const plaintext = overrides.storedPassword ?? 'correct-document-password'
  const storedHash = await hashPassword(plaintext)
  const rateLimiter = createRateLimiter({ windowMs: 60_000, maxAttempts: 3 })

  const {
    storedPassword: _storedPassword,
    password = plaintext,
    ...rest
  } = overrides

  return {
    password,
    storedHash,
    enabled: true,
    collection: COLLECTION,
    id: DOC_ID,
    version: VERSION,
    secret: SECRET,
    ttlSeconds: TTL_SECONDS,
    rateKey: `${COLLECTION}:${DOC_ID}`,
    rateLimiter,
    originOk: true,
    ...rest,
  }
}

describe('handleUnlockAttempt', () => {
  it('wrong password → ok false 401, no token', async () => {
    const args = await baseUnlockArgs({ password: 'wrong-password' })
    const result = await handleUnlockAttempt(args)

    expect(result.ok).toBe(false)
    if (result.ok) {
      return
    }
    expect(result.status).toBe(401)
    expect(result.error).toBe('Invalid password')
    expect('token' in result).toBe(false)
  })

  it('right password → token issued, cookie name scoped', async () => {
    const args = await baseUnlockArgs()
    const result = await handleUnlockAttempt(args)

    expect(result.ok).toBe(true)
    if (!result.ok) {
      return
    }
    expect(result.token.length).toBeGreaterThan(0)
    expect(result.cookieName).toBe(
      getUnlockCookieName(COOKIE_PREFIX, COLLECTION, DOC_ID),
    )
    expect(
      verifyUnlockToken(result.token, SECRET, {
        collection: COLLECTION,
        id: DOC_ID,
        version: VERSION,
      }),
    ).toBe(true)
    expect(result.cookieOptions.httpOnly).toBe(true)
    expect(result.cookieOptions.sameSite).toBe('Lax')
    expect(result.setCookieHeader).toContain('HttpOnly')
    expect(result.setCookieHeader).toContain(`SameSite=Lax`)
    expect(result.setCookieHeader).not.toContain('right-password')
    expect(result.setCookieHeader).not.toContain('correct-document-password')
  })

  it('rate limit after N failures → 429', async () => {
    const rateLimiter = createRateLimiter({ windowMs: 60_000, maxAttempts: 3 })
    const storedHash = await hashPassword('right-password')
    const rateKey = 'posts:rate-limit-doc'

    for (let i = 0; i < 3; i += 1) {
      const fail = await handleUnlockAttempt({
        password: 'wrong',
        storedHash,
        enabled: true,
        collection: COLLECTION,
        id: DOC_ID,
        version: VERSION,
        secret: SECRET,
        ttlSeconds: TTL_SECONDS,
        rateKey,
        rateLimiter,
        originOk: true,
      })
      expect(fail.ok).toBe(false)
      if (!fail.ok) {
        expect(fail.status).toBe(401)
      }
    }

    const limited = await handleUnlockAttempt({
      password: 'wrong',
      storedHash,
      enabled: true,
      collection: COLLECTION,
      id: DOC_ID,
      version: VERSION,
      secret: SECRET,
      ttlSeconds: TTL_SECONDS,
      rateKey,
      rateLimiter,
      originOk: true,
    })

    expect(limited.ok).toBe(false)
    if (limited.ok) {
      return
    }
    expect(limited.status).toBe(429)
    expect(limited.error.length).toBeGreaterThan(0)
  })

  it('originOk false → 403', async () => {
    const args = await baseUnlockArgs({ originOk: false })
    const result = await handleUnlockAttempt(args)

    expect(result.ok).toBe(false)
    if (result.ok) {
      return
    }
    expect(result.status).toBe(403)
  })

  it('success after failures resets limiter', async () => {
    const rateLimiter = createRateLimiter({ windowMs: 60_000, maxAttempts: 3 })
    const password = 'reset-limiter-password'
    const storedHash = await hashPassword(password)
    const rateKey = 'posts:reset-doc'

    for (let i = 0; i < 2; i += 1) {
      const fail = await handleUnlockAttempt({
        password: 'wrong',
        storedHash,
        enabled: true,
        collection: COLLECTION,
        id: DOC_ID,
        version: VERSION,
        secret: SECRET,
        ttlSeconds: TTL_SECONDS,
        rateKey,
        rateLimiter,
        originOk: true,
      })
      expect(fail.ok).toBe(false)
    }

    const success = await handleUnlockAttempt({
      password,
      storedHash,
      enabled: true,
      collection: COLLECTION,
      id: DOC_ID,
      version: VERSION,
      secret: SECRET,
      ttlSeconds: TTL_SECONDS,
      rateKey,
      rateLimiter,
      originOk: true,
    })
    expect(success.ok).toBe(true)

    // After reset, maxAttempts failures are allowed again before 429.
    for (let i = 0; i < 3; i += 1) {
      const fail = await handleUnlockAttempt({
        password: 'wrong-again',
        storedHash,
        enabled: true,
        collection: COLLECTION,
        id: DOC_ID,
        version: VERSION,
        secret: SECRET,
        ttlSeconds: TTL_SECONDS,
        rateKey,
        rateLimiter,
        originOk: true,
      })
      expect(fail.ok).toBe(false)
      if (!fail.ok) {
        expect(fail.status).toBe(401)
      }
    }

    const limited = await handleUnlockAttempt({
      password: 'wrong-again',
      storedHash,
      enabled: true,
      collection: COLLECTION,
      id: DOC_ID,
      version: VERSION,
      secret: SECRET,
      ttlSeconds: TTL_SECONDS,
      rateKey,
      rateLimiter,
      originOk: true,
    })
    expect(limited.ok).toBe(false)
    if (!limited.ok) {
      expect(limited.status).toBe(429)
    }
  })
})

describe('handleLock', () => {
  it('lock returns clear cookie name', () => {
    const result = handleLock({
      collection: COLLECTION,
      id: DOC_ID,
      cookiePrefix: COOKIE_PREFIX,
    })

    expect(result.clear).toBe(true)
    expect(result.cookieName).toBe(
      getUnlockCookieName(COOKIE_PREFIX, COLLECTION, DOC_ID),
    )
  })
})

describe('assertSameOrigin', () => {
  it('accepts matching Origin against trusted list', () => {
    expect(
      assertSameOrigin(
        { headers: { origin: 'https://app.example.com' } },
        ['https://app.example.com'],
      ),
    ).toBe(true)
  })

  it('rejects missing Origin/Referer when trustedOrigins is non-empty', () => {
    expect(assertSameOrigin({ headers: {} }, ['https://app.example.com'])).toBe(
      false,
    )
  })

  it('rejects cross-origin Origin', () => {
    expect(
      assertSameOrigin(
        { headers: { origin: 'https://evil.example' } },
        ['https://app.example.com'],
      ),
    ).toBe(false)
  })

  it('accepts matching Referer origin when Origin is absent', () => {
    expect(
      assertSameOrigin(
        { headers: { referer: 'https://app.example.com/posts/1' } },
        ['https://app.example.com'],
      ),
    ).toBe(true)
  })
})

describe('createRateLimiter', () => {
  it('allows up to maxAttempts then blocks with retryAfterMs', async () => {
    const limiter = createRateLimiter({ windowMs: 10_000, maxAttempts: 2 })
    const key = 'ip:1'

    expect((await limiter.check(key)).allowed).toBe(true)
    expect((await limiter.check(key)).allowed).toBe(true)
    const blocked = await limiter.check(key)
    expect(blocked.allowed).toBe(false)
    if (blocked.allowed) {
      return
    }
    expect(typeof blocked.retryAfterMs).toBe('number')
    expect(blocked.retryAfterMs > 0).toBe(true)

    await limiter.reset(key)
    expect((await limiter.check(key)).allowed).toBe(true)
  })
})

describe('createUnlockEndpoints', () => {
  it('returns unlock and lock endpoint descriptors for Payload wiring', () => {
    const endpoints = createUnlockEndpoints({
      collections: [COLLECTION],
      cookiePrefix: COOKIE_PREFIX,
      tokenExpiration: TTL_SECONDS,
      trustedOrigins: ['https://app.example.com'],
    })

    expect(endpoints.length).toBeGreaterThanOrEqual(2)
    const unlock = endpoints.find((e) => e.path.includes('unlock'))
    const lock = endpoints.find((e) => e.path.includes('lock'))
    expect(unlock?.method.toLowerCase()).toBe('post')
    expect(lock?.method.toLowerCase()).toBe('post')
    expect(typeof unlock?.handlerNotes).toBe('string')
    expect(typeof lock?.handlerNotes).toBe('string')
  })
})
