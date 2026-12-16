import { describe, expect, it } from 'vitest'
import { createUnlockToken, getUnlockCookieName } from '../../src/crypto/token.js'
import {
  defaultWhitelistUsers,
  gateDocumentAfterRead,
  hasValidUnlock,
} from '../../src/hooks/afterReadGate.js'

const SECRET = 'test-hmac-secret-key-do-not-use-in-prod'
const COOKIE_PREFIX = 'payload-pp'
const COLLECTION = 'posts'
const DOC_ID = 'doc-42'
const VERSION = 3
const NOW = 1_700_000_000

/**
 * Builds a locked document fixture with optional overrides.
 *
 * @param overrides - Partial doc fields merged onto the base fixture.
 * @returns A locked document with passwordProtection enabled.
 */
function lockedDoc(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> & { id: string } {
  return {
    id: DOC_ID,
    title: 'Secret title',
    body: 'Secret body',
    passwordProtection: {
      enabled: true,
      hash: 'scrypt-v1$salt$hashvalue',
      version: VERSION,
    },
    ...overrides,
  }
}

/**
 * Builds a Cookie header with a valid unlock token for the fixture doc.
 *
 * @returns Cookie header string.
 */
function validUnlockCookieHeader(): string {
  const token = createUnlockToken(
    { collection: COLLECTION, id: DOC_ID, version: VERSION },
    SECRET,
    3600,
    NOW,
  )
  const name = getUnlockCookieName(COOKIE_PREFIX, COLLECTION, DOC_ID)
  return `${name}=${token}`
}

describe('defaultWhitelistUsers', () => {
  it('rejects a random authenticated user (not Boolean(user))', () => {
    expect(defaultWhitelistUsers({ user: { id: 'x' }, doc: lockedDoc() })).toBe(false)
    expect(defaultWhitelistUsers({ user: { id: 'x', email: 'a@b.c' }, doc: lockedDoc() })).toBe(
      false,
    )
    expect(defaultWhitelistUsers({ user: true, doc: lockedDoc() })).toBe(false)
    expect(defaultWhitelistUsers({ user: 'admin', doc: lockedDoc() })).toBe(false)
  })

  it('allows users with canUpdate true', () => {
    expect(defaultWhitelistUsers({ user: { id: '1', canUpdate: true }, doc: lockedDoc() })).toBe(
      true,
    )
  })

  it('allows users with roles including admin', () => {
    expect(
      defaultWhitelistUsers({ user: { id: '1', roles: ['editor', 'admin'] }, doc: lockedDoc() }),
    ).toBe(true)
  })

  it('rejects users with canUpdate false and no admin role', () => {
    expect(
      defaultWhitelistUsers({
        user: { id: '1', canUpdate: false, roles: ['viewer'] },
        doc: lockedDoc(),
      }),
    ).toBe(false)
  })

  it('allows Payload admin users (collection users + id)', () => {
    expect(
      defaultWhitelistUsers({
        user: { id: '1', email: 'dev@payloadcms.com', collection: 'users' },
        doc: lockedDoc(),
      }),
    ).toBe(true)
  })

  it('rejects public-auth collections that are not users', () => {
    expect(
      defaultWhitelistUsers({
        user: { id: '1', collection: 'customers' },
        doc: lockedDoc(),
      }),
    ).toBe(false)
  })
})

describe('hasValidUnlock', () => {
  it('returns true for a valid unlock cookie', () => {
    expect(
      hasValidUnlock({
        cookieHeader: validUnlockCookieHeader(),
        cookiePrefix: COOKIE_PREFIX,
        collection: COLLECTION,
        id: DOC_ID,
        version: VERSION,
        secret: SECRET,
        nowSeconds: NOW,
      }),
    ).toBe(true)
  })

  it('returns false for a wrong/tampered token', () => {
    const name = getUnlockCookieName(COOKIE_PREFIX, COLLECTION, DOC_ID)
    expect(
      hasValidUnlock({
        cookieHeader: `${name}=not-a-valid-token`,
        cookiePrefix: COOKIE_PREFIX,
        collection: COLLECTION,
        id: DOC_ID,
        version: VERSION,
        secret: SECRET,
        nowSeconds: NOW,
      }),
    ).toBe(false)
  })

  it('returns false when cookie header is missing', () => {
    expect(
      hasValidUnlock({
        cookieHeader: null,
        cookiePrefix: COOKIE_PREFIX,
        collection: COLLECTION,
        id: DOC_ID,
        version: VERSION,
        secret: SECRET,
        nowSeconds: NOW,
      }),
    ).toBe(false)
  })
})

describe('gateDocumentAfterRead', () => {
  it('returns stub when locked with no unlock and no whitelist', () => {
    const result = gateDocumentAfterRead({
      doc: lockedDoc(),
      collection: COLLECTION,
      secret: SECRET,
      cookieHeader: null,
      nowSeconds: NOW,
    })
    expect(result).toEqual({
      id: DOC_ID,
      passwordProtected: true,
      title: '',
      body: '',
    })
  })

  it('restores full doc when unlock cookie is valid and strips hash', () => {
    const result = gateDocumentAfterRead({
      doc: lockedDoc(),
      collection: COLLECTION,
      secret: SECRET,
      cookieHeader: validUnlockCookieHeader(),
      cookiePrefix: COOKIE_PREFIX,
      nowSeconds: NOW,
    })
    expect(result.id).toBe(DOC_ID)
    expect(result.title).toBe('Secret title')
    expect(result.body).toBe('Secret body')
    expect(result.passwordProtected).toBeUndefined()
    const pp = result.passwordProtection as Record<string, unknown> | undefined
    expect(pp).toBeDefined()
    expect(pp?.enabled).toBe(true)
    expect(pp?.version).toBe(VERSION)
    expect(pp?.hash).toBeUndefined()
    expect(JSON.stringify(result).includes('scrypt-v1')).toBe(false)
  })

  it('returns stub for wrong unlock token', () => {
    const name = getUnlockCookieName(COOKIE_PREFIX, COLLECTION, DOC_ID)
    const result = gateDocumentAfterRead({
      doc: lockedDoc(),
      collection: COLLECTION,
      secret: SECRET,
      cookieHeader: `${name}=garbage.token`,
      cookiePrefix: COOKIE_PREFIX,
      nowSeconds: NOW,
    })
    expect(result).toEqual({
      id: DOC_ID,
      passwordProtected: true,
      title: '',
      body: '',
    })
  })

  it('does not whitelist a random authenticated user', () => {
    const result = gateDocumentAfterRead({
      doc: lockedDoc(),
      collection: COLLECTION,
      secret: SECRET,
      user: { id: 'x' },
      cookieHeader: null,
      nowSeconds: NOW,
    })
    expect(result).toEqual({
      id: DOC_ID,
      passwordProtected: true,
      title: '',
      body: '',
    })
  })

  it('whitelists canUpdate and admin users and strips hash', () => {
    const canUpdateResult = gateDocumentAfterRead({
      doc: lockedDoc(),
      collection: COLLECTION,
      secret: SECRET,
      user: { id: '1', canUpdate: true },
      cookieHeader: null,
      nowSeconds: NOW,
    })
    expect(canUpdateResult.title).toBe('Secret title')
    expect(
      (canUpdateResult.passwordProtection as Record<string, unknown> | undefined)?.hash,
    ).toBeUndefined()

    const adminResult = gateDocumentAfterRead({
      doc: lockedDoc(),
      collection: COLLECTION,
      secret: SECRET,
      user: { id: '2', roles: ['admin'] },
      cookieHeader: null,
      nowSeconds: NOW,
    })
    expect(adminResult.body).toBe('Secret body')
    expect(
      (adminResult.passwordProtection as Record<string, unknown> | undefined)?.hash,
    ).toBeUndefined()
  })

  it('passes through when passwordProtection.enabled is not true and strips hash', () => {
    const doc = lockedDoc({
      passwordProtection: {
        enabled: false,
        hash: 'scrypt-v1$salt$hashvalue',
        version: 1,
      },
    })
    const result = gateDocumentAfterRead({
      doc,
      collection: COLLECTION,
      secret: SECRET,
      cookieHeader: null,
      nowSeconds: NOW,
    })
    expect(result.title).toBe('Secret title')
    expect(result.passwordProtected).toBeUndefined()
    expect(
      (result.passwordProtection as Record<string, unknown> | undefined)?.hash,
    ).toBeUndefined()
  })

  it('never includes hash in any full-doc output path', () => {
    const paths = [
      gateDocumentAfterRead({
        doc: lockedDoc({
          passwordProtection: { enabled: false, hash: 'scrypt-v1$secret', version: 1 },
        }),
        collection: COLLECTION,
        secret: SECRET,
      }),
      gateDocumentAfterRead({
        doc: lockedDoc(),
        collection: COLLECTION,
        secret: SECRET,
        user: { canUpdate: true },
      }),
      gateDocumentAfterRead({
        doc: lockedDoc(),
        collection: COLLECTION,
        secret: SECRET,
        cookieHeader: validUnlockCookieHeader(),
        cookiePrefix: COOKIE_PREFIX,
        nowSeconds: NOW,
      }),
    ]
    for (const result of paths) {
      expect(JSON.stringify(result).includes('hash')).toBe(false)
      expect(JSON.stringify(result).includes('scrypt-v1')).toBe(false)
    }
  })
})
