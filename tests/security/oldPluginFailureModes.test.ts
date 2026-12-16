/**
 * Regression suite: every known failure mode of the abandoned
 * payload-plugin-password-protection (0.0.2 / Express-era) must stay fixed.
 */
import { describe, expect, it } from 'vitest'
import { hashPassword, isHashedSecret, verifyPassword } from '../../src/crypto/hash.js'
import {
  createUnlockToken,
  getUnlockCookieName,
  verifyUnlockToken,
} from '../../src/crypto/token.js'
import {
  assertSameOrigin,
  createRateLimiter,
  handleUnlockAttempt,
} from '../../src/endpoints/unlock.js'
import {
  applyPasswordWrite,
  canReadHashField,
  createPasswordProtectionFields,
} from '../../src/fields/passwordProtectionFields.js'
import { getPasswordGatedDoc } from '../../src/helpers/getPasswordGatedDoc.js'
import {
  defaultWhitelistUsers,
  gateDocumentAfterRead,
} from '../../src/hooks/afterReadGate.js'
import { documentPasswordPlugin } from '../../src/index.js'

const SECRET = 'old-plugin-regression-secret'
const COLLECTION = 'pages'
const DOC_ID = 'page-embargo-1'
const PASSWORD = 'preview-secret-2022'

/**
 * Builds a locked document fixture.
 *
 * @param protection - Stored protection fields.
 * @returns Document with content fields.
 */
function lockedDoc(protection: {
  enabled: boolean
  hash: string | null
  version: number
}): Record<string, unknown> & { id: string } {
  return {
    id: DOC_ID,
    title: 'Embargoed launch',
    richText: [{ children: [{ text: 'secret copy' }] }],
    passwordProtection: { ...protection },
  }
}

describe('old plugin failure modes must remain fixed', () => {
  it('F1: never stores plaintext password at rest (old: docPassword text field)', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    expect(written.hash).not.toBe(PASSWORD)
    expect(written.hash).not.toContain(PASSWORD)
    expect(isHashedSecret(written.hash as string)).toBe(true)
    expect(await verifyPassword(PASSWORD, written.hash as string)).toBe(true)
  })

  it('F2: unlock cookie/token is never the plaintext password (old: res.cookie(..., password))', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const result = await handleUnlockAttempt({
      password: PASSWORD,
      storedHash: written.hash,
      enabled: true,
      collection: COLLECTION,
      id: DOC_ID,
      version: written.version,
      secret: SECRET,
      ttlSeconds: 7200,
      rateKey: 'f2',
      rateLimiter: createRateLimiter({ windowMs: 60_000, maxAttempts: 20 }),
      originOk: true,
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.token).not.toBe(PASSWORD)
    expect(result.token.includes(PASSWORD)).toBe(false)
    expect(
      verifyUnlockToken(result.token, SECRET, {
        collection: COLLECTION,
        id: DOC_ID,
        version: written.version,
      }),
    ).toBe(true)
  })

  it('F3: Local API is not auto-bypassed (old: payloadAPI === "local" whitelist)', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const doc = lockedDoc({
      enabled: true,
      hash: written.hash,
      version: written.version,
    })
    // Simulate a Local API load that already has the full doc (overrideAccess default).
    const gated = getPasswordGatedDoc({
      doc,
      collection: COLLECTION,
      secret: SECRET,
      // No cookies — visitor/public SSR path
    })
    expect(gated).toEqual({ id: DOC_ID, passwordProtected: true, title: '' })
    expect(gated['title']).toBe('')
  })

  it('F4: random authenticated user is not whitelisted (old: Boolean(user))', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const doc = lockedDoc({
      enabled: true,
      hash: written.hash,
      version: written.version,
    })
    expect(defaultWhitelistUsers({ user: { id: 'u1', email: 'a@b.c' }, doc })).toBe(
      false,
    )
    const gated = gateDocumentAfterRead({
      doc,
      collection: COLLECTION,
      secret: SECRET,
      user: { id: 'u1', email: 'a@b.c' },
    })
    expect(gated).toEqual({ id: DOC_ID, passwordProtected: true, title: '' })
  })

  it('F5: hash field access.read always denies (old: password field readable)', () => {
    expect(canReadHashField()).toBe(false)
    const fields = createPasswordProtectionFields()
    const group = fields.find((f) => f.name === 'passwordProtection')
    expect(group?.type).toBe('group')
    const hashField = group?.fields?.find((f) => f.name === 'hash')
    expect(hashField).toBeDefined()
    expect(hashField?.access?.read?.({})).toBe(false)
  })

  it('F6: unlock is rate-limited (old: unlimited POST /validate-password)', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const limiter = createRateLimiter({ windowMs: 60_000, maxAttempts: 3 })
    const base = {
      password: 'wrong',
      storedHash: written.hash,
      enabled: true,
      collection: COLLECTION,
      id: DOC_ID,
      version: written.version,
      secret: SECRET,
      ttlSeconds: 7200,
      rateKey: 'f6-brute',
      rateLimiter: limiter,
      originOk: true,
    }
    expect((await handleUnlockAttempt(base)).ok).toBe(false)
    expect((await handleUnlockAttempt(base)).ok).toBe(false)
    expect((await handleUnlockAttempt(base)).ok).toBe(false)
    const blocked = await handleUnlockAttempt(base)
    expect(blocked.ok).toBe(false)
    if (blocked.ok) return
    expect(blocked.status).toBe(429)
  })

  it('F7: cross-origin unlock is rejected (old: no CSRF/Origin check)', async () => {
    expect(
      assertSameOrigin(
        { headers: { origin: 'https://evil.example' } },
        ['https://trusted.example'],
      ),
    ).toBe(false)
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const result = await handleUnlockAttempt({
      password: PASSWORD,
      storedHash: written.hash,
      enabled: true,
      collection: COLLECTION,
      id: DOC_ID,
      version: written.version,
      secret: SECRET,
      ttlSeconds: 7200,
      rateKey: 'f7',
      rateLimiter: createRateLimiter({ windowMs: 60_000, maxAttempts: 20 }),
      originOk: false,
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.status).toBe(403)
  })

  it('F8: password change bumps version and invalidates prior unlock (old: cookie=password stayed valid until expiry if password unchanged; rotation must kill tokens)', async () => {
    const first = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const token = createUnlockToken(
      { collection: COLLECTION, id: DOC_ID, version: first.version },
      SECRET,
      7200,
    )
    expect(
      verifyUnlockToken(token, SECRET, {
        collection: COLLECTION,
        id: DOC_ID,
        version: first.version,
      }),
    ).toBe(true)

    const rotated = await applyPasswordWrite({
      existing: {
        hash: first.hash,
        version: first.version,
        enabled: true,
      },
      password: 'new-password-after-leak',
    })
    expect(rotated.version).toBeGreaterThan(first.version)
    expect(
      verifyUnlockToken(token, SECRET, {
        collection: COLLECTION,
        id: DOC_ID,
        version: rotated.version,
      }),
    ).toBe(false)

    const cookieName = getUnlockCookieName('payload-pp', COLLECTION, DOC_ID)
    const gated = gateDocumentAfterRead({
      doc: lockedDoc({
        enabled: true,
        hash: rotated.hash,
        version: rotated.version,
      }),
      collection: COLLECTION,
      secret: SECRET,
      cookieHeader: `${cookieName}=${token}`,
    })
    expect(gated).toEqual({ id: DOC_ID, passwordProtected: true, title: '' })
  })

  it('F9: verify uses constant-time compare path and rejects wrong password (old: === on plaintext)', async () => {
    const hash = await hashPassword(PASSWORD)
    expect(await verifyPassword(PASSWORD, hash)).toBe(true)
    expect(await verifyPassword('almost-' + PASSWORD, hash)).toBe(false)
    expect(await verifyPassword(PASSWORD, 'not-a-hash')).toBe(false)
  })

  it('F10: gated responses never include hash or content when locked (old: soft redaction gaps)', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const doc = lockedDoc({
      enabled: true,
      hash: written.hash,
      version: written.version,
    })
    const stub = gateDocumentAfterRead({
      doc,
      collection: COLLECTION,
      secret: SECRET,
    })
    const json = JSON.stringify(stub)
    expect(stub).toMatchObject({ id: DOC_ID, passwordProtected: true, title: '' })
    expect(stub.title).toBe('')
    expect(json).not.toContain(String(written.hash))
    expect(json).not.toContain('Embargoed')
    expect(json).not.toContain('secret copy')
    expect(json).not.toContain('scrypt-v1')
  })

  it('F11: unlocked full doc still strips hash from output (old: password field could leak)', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const token = createUnlockToken(
      { collection: COLLECTION, id: DOC_ID, version: written.version },
      SECRET,
      7200,
    )
    const cookieName = getUnlockCookieName('payload-pp', COLLECTION, DOC_ID)
    const full = gateDocumentAfterRead({
      doc: lockedDoc({
        enabled: true,
        hash: written.hash,
        version: written.version,
      }),
      collection: COLLECTION,
      secret: SECRET,
      cookieHeader: `${cookieName}=${token}`,
    })
    expect(full.title).toBe('Embargoed launch')
    const pp = full.passwordProtection as Record<string, unknown> | undefined
    expect(pp?.hash).toBeUndefined()
    expect(JSON.stringify(full)).not.toContain(String(written.hash))
  })

  it('F12: plugin does not inject Express middleware patterns / does inject afterRead+endpoints (old: express.middleware)', () => {
    const transform = documentPasswordPlugin({
      collections: [COLLECTION],
      trustedOrigins: ['http://localhost:3000'],
    }) as unknown as (c: {
      secret: string
      collections: Array<{ slug: string; fields: unknown[] }>
    }) => {
      collections?: Array<{
        slug: string
        hooks?: { afterRead?: unknown[] }
        endpoints?: unknown[]
      }>
    }
    const config = transform({
      secret: SECRET,
      collections: [
        { slug: COLLECTION, fields: [{ name: 'title', type: 'text' }] },
        { slug: 'posts', fields: [{ name: 'title', type: 'text' }] },
      ],
      // Intentionally no express key — Payload 3 style
    })
    expect(config).not.toHaveProperty('express')
    const pages = config.collections?.find((c) => c.slug === COLLECTION)
    const posts = config.collections?.find((c) => c.slug === 'posts')
    expect(Array.isArray(pages?.hooks?.afterRead)).toBe(true)
    expect((pages?.hooks?.afterRead?.length ?? 0) > 0).toBe(true)
    expect(Array.isArray(pages?.endpoints)).toBe(true)
    expect((pages?.endpoints?.length ?? 0) > 0).toBe(true)
    expect(posts?.hooks?.afterRead).toBeUndefined()
  })

  it('F13: admin/update capability can whitelist; mere login cannot (old: any user)', () => {
    const doc = { id: DOC_ID }
    expect(defaultWhitelistUsers({ user: { id: '1' }, doc })).toBe(false)
    expect(defaultWhitelistUsers({ user: { id: '1', canUpdate: true }, doc })).toBe(
      true,
    )
    expect(
      defaultWhitelistUsers({ user: { id: '1', roles: ['admin'] }, doc }),
    ).toBe(true)
    expect(
      defaultWhitelistUsers({ user: { id: '1', roles: ['customer'] }, doc }),
    ).toBe(false)
  })
})
