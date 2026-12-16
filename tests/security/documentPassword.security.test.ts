import { describe, expect, it } from 'vitest'
import {
  applyPasswordWrite,
  assertSameOrigin,
  buildUnlockHandler,
  createRateLimiter,
  gateDocumentAfterRead,
  getUnlockCookieName,
  handleUnlockAttempt,
  HASH_SCHEME_PREFIX,
} from '../../src/index.js'

const SECRET = 'security-suite-hmac-secret'
const COOKIE_PREFIX = 'payload-pp'
const COLLECTION = 'posts'
const DOC_ID = 'sec-doc-1'
const PLAINTEXT = 'correct-horse-battery'
const TTL_SECONDS = 7200

/**
 * Builds a document from password-write state plus content fields.
 *
 * @param protection - Stored protection group fields.
 * @returns Full document fixture.
 */
function buildDoc(protection: {
  enabled: boolean
  hash: string | null
  version: number
}): Record<string, unknown> & { id: string } {
  return {
    id: DOC_ID,
    title: 'Classified title',
    body: 'Classified body content',
    passwordProtection: {
      enabled: protection.enabled,
      hash: protection.hash,
      version: protection.version,
    },
  }
}

describe('document password security suite (pure, no Payload server)', () => {
  it('end-to-end: write → stub → unlock fail/succeed → cookie gate → tamper → rotate → CSRF/rate → no hash leak', async () => {
    // 1. applyPasswordWrite sets hash
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0, enabled: false },
      password: PLAINTEXT,
    })
    expect(written.enabled).toBe(true)
    expect(written.version).toBe(1)
    expect(written.hash).toBeTypeOf('string')
    expect(written.hash?.startsWith(`${HASH_SCHEME_PREFIX}$`)).toBe(true)
    const storedHash = written.hash as string

    let doc = buildDoc({
      enabled: written.enabled,
      hash: storedHash,
      version: written.version,
    })

    // 2. gateDocumentAfterRead returns stub
    const stubbed = gateDocumentAfterRead({
      doc,
      collection: COLLECTION,
      secret: SECRET,
      cookieHeader: null,
      cookiePrefix: COOKIE_PREFIX,
    })
    expect(stubbed).toEqual({ id: DOC_ID, passwordProtected: true, title: '', body: '' })

    // 9a (early): JSON.stringify(gated) never contains scrypt-v1 hash material when stubbed
    const stubJson = JSON.stringify(stubbed)
    expect(stubJson).not.toContain(HASH_SCHEME_PREFIX)
    expect(stubJson).not.toContain(storedHash)
    expect(stubJson).not.toContain('Classified')

    const rateLimiter = createRateLimiter({ windowMs: 60_000, maxAttempts: 10 })

    // 3. handleUnlockAttempt with wrong password fails
    const wrong = await handleUnlockAttempt({
      password: 'wrong-password',
      storedHash,
      enabled: true,
      collection: COLLECTION,
      id: DOC_ID,
      version: written.version,
      secret: SECRET,
      ttlSeconds: TTL_SECONDS,
      rateKey: `${COLLECTION}:${DOC_ID}:wrong`,
      rateLimiter,
      originOk: true,
      cookiePrefix: COOKIE_PREFIX,
    })
    expect(wrong.ok).toBe(false)
    if (!wrong.ok) {
      expect(wrong.status).toBe(401)
    }

    // 4. handleUnlockAttempt with right password returns token
    const unlock = await handleUnlockAttempt({
      password: PLAINTEXT,
      storedHash,
      enabled: true,
      collection: COLLECTION,
      id: DOC_ID,
      version: written.version,
      secret: SECRET,
      ttlSeconds: TTL_SECONDS,
      rateKey: `${COLLECTION}:${DOC_ID}:right`,
      rateLimiter,
      originOk: true,
      cookiePrefix: COOKIE_PREFIX,
    })
    expect(unlock.ok).toBe(true)
    if (!unlock.ok) {
      return
    }
    expect(unlock.token.length).toBeGreaterThan(0)
    expect(unlock.cookieName).toBe(
      getUnlockCookieName(COOKIE_PREFIX, COLLECTION, DOC_ID),
    )

    // 5. gate with cookie containing token returns full doc without hash
    const cookieHeader = `${unlock.cookieName}=${encodeURIComponent(unlock.token)}`
    const unlocked = gateDocumentAfterRead({
      doc,
      collection: COLLECTION,
      secret: SECRET,
      cookieHeader,
      cookiePrefix: COOKIE_PREFIX,
    })
    expect(unlocked.passwordProtected).toBeUndefined()
    expect(unlocked.title).toBe('Classified title')
    expect(unlocked.body).toBe('Classified body content')
    const unlockedPp = unlocked.passwordProtection as
      | Record<string, unknown>
      | undefined
    expect(unlockedPp).toBeDefined()
    expect(unlockedPp?.enabled).toBe(true)
    expect(unlockedPp?.version).toBe(1)
    expect('hash' in (unlockedPp ?? {})).toBe(false)

    // 9b: full doc responses never include hash field
    const unlockedJson = JSON.stringify(unlocked)
    expect(unlockedJson).not.toContain('"hash"')
    expect(unlockedJson).not.toContain(storedHash)
    expect(unlockedJson).not.toContain(HASH_SCHEME_PREFIX)

    // 6. tampered token → stub
    const tamperedToken = `${unlock.token.slice(0, -4)}xxxx`
    const tamperedCookie = `${unlock.cookieName}=${encodeURIComponent(tamperedToken)}`
    const tamperedGate = gateDocumentAfterRead({
      doc,
      collection: COLLECTION,
      secret: SECRET,
      cookieHeader: tamperedCookie,
      cookiePrefix: COOKIE_PREFIX,
    })
    expect(tamperedGate).toEqual({ id: DOC_ID, passwordProtected: true, title: '', body: '' })

    // 7. bump version via applyPasswordWrite → old token fails → stub
    const rotated = await applyPasswordWrite({
      existing: {
        hash: storedHash,
        version: written.version,
        enabled: true,
      },
      password: 'new-secret-password',
    })
    expect(rotated.version).toBe(written.version + 1)
    expect(rotated.hash).not.toBe(storedHash)

    doc = buildDoc({
      enabled: rotated.enabled,
      hash: rotated.hash,
      version: rotated.version,
    })

    const afterRotate = gateDocumentAfterRead({
      doc,
      collection: COLLECTION,
      secret: SECRET,
      cookieHeader,
      cookiePrefix: COOKIE_PREFIX,
    })
    expect(afterRotate).toEqual({ id: DOC_ID, passwordProtected: true, title: '', body: '' })
    expect(JSON.stringify(afterRotate)).not.toContain(HASH_SCHEME_PREFIX)
    expect(JSON.stringify(afterRotate)).not.toContain(rotated.hash as string)

    // 8. assertSameOrigin / rate limit still fail closed
    expect(
      assertSameOrigin(
        { headers: {} },
        ['https://trusted.example.com'],
      ),
    ).toBe(false)
    expect(
      assertSameOrigin(
        { headers: { origin: 'https://evil.example.com' } },
        ['https://trusted.example.com'],
      ),
    ).toBe(false)

    const tightLimiter = createRateLimiter({ windowMs: 60_000, maxAttempts: 2 })
    const rateKey = `${COLLECTION}:${DOC_ID}:flood`
    const failArgs = {
      password: 'nope',
      storedHash: rotated.hash,
      enabled: true,
      collection: COLLECTION,
      id: DOC_ID,
      version: rotated.version,
      secret: SECRET,
      ttlSeconds: TTL_SECONDS,
      rateKey,
      rateLimiter: tightLimiter,
      originOk: true,
      cookiePrefix: COOKIE_PREFIX,
    } as const

    const r1 = await handleUnlockAttempt({ ...failArgs })
    const r2 = await handleUnlockAttempt({ ...failArgs })
    const r3 = await handleUnlockAttempt({ ...failArgs })
    expect(r1.ok).toBe(false)
    expect(r2.ok).toBe(false)
    expect(r3.ok).toBe(false)
    if (!r3.ok) {
      expect(r3.status).toBe(429)
    }

    // Origin fail-closed via buildUnlockHandler
    const handler = buildUnlockHandler({
      getDoc: () => ({
        passwordProtection: {
          enabled: true,
          hash: rotated.hash,
          version: rotated.version,
        },
      }),
      secret: SECRET,
      collection: COLLECTION,
      cookiePrefix: COOKIE_PREFIX,
      ttlSeconds: TTL_SECONDS,
      trustedOrigins: ['https://trusted.example.com'],
      rateLimiter: createRateLimiter({ windowMs: 60_000, maxAttempts: 5 }),
    })
    const csrfFail = await handler({
      id: DOC_ID,
      body: { password: 'new-secret-password' },
      headers: { origin: 'https://evil.example.com' },
    })
    expect(csrfFail.ok).toBe(false)
    if (!csrfFail.ok) {
      expect(csrfFail.status).toBe(403)
    }
  })
})
