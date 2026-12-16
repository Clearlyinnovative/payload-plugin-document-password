import { describe, expect, it } from 'vitest'
import { createUnlockToken, getUnlockCookieName } from '../../src/crypto/token.js'
import { getPasswordGatedDoc } from '../../src/helpers/getPasswordGatedDoc.js'

const SECRET = 'test-hmac-secret-key-do-not-use-in-prod'
const COOKIE_PREFIX = 'payload-pp'
const COLLECTION = 'posts'
const DOC_ID = 'doc-99'
const VERSION = 2

/**
 * Builds a locked document fixture.
 *
 * @returns Locked doc with passwordProtection enabled.
 */
function lockedDoc(): Record<string, unknown> & { id: string } {
  return {
    id: DOC_ID,
    title: 'Local API secret',
    passwordProtection: {
      enabled: true,
      hash: 'scrypt-v1$salt$localapihash',
      version: VERSION,
    },
  }
}

describe('getPasswordGatedDoc', () => {
  it('stubs a locked doc without unlock proof (no Local API auto-bypass)', () => {
    // Payload Local API defaults overrideAccess:true — this helper must still gate.
    const result = getPasswordGatedDoc({
      doc: lockedDoc(),
      collection: COLLECTION,
      secret: SECRET,
      user: { id: 'local-api-caller' },
    })
    expect(result).toEqual({ id: DOC_ID, passwordProtected: true, title: '' })
  })

  it('restores the full doc when cookies carry a valid unlock token and strips hash', () => {
    // Mint against wall clock — helper does not accept a frozen nowSeconds.
    const token = createUnlockToken(
      { collection: COLLECTION, id: DOC_ID, version: VERSION },
      SECRET,
      3600,
    )
    const name = getUnlockCookieName(COOKIE_PREFIX, COLLECTION, DOC_ID)
    const result = getPasswordGatedDoc({
      doc: lockedDoc(),
      collection: COLLECTION,
      secret: SECRET,
      cookies: `${name}=${token}`,
      cookiePrefix: COOKIE_PREFIX,
    })
    expect(result.title).toBe('Local API secret')
    expect(
      (result.passwordProtection as Record<string, unknown> | undefined)?.hash,
    ).toBeUndefined()
    expect(JSON.stringify(result).includes('scrypt-v1')).toBe(false)
  })

  it('does not treat a random Local API user as whitelisted', () => {
    const result = getPasswordGatedDoc({
      doc: lockedDoc(),
      collection: COLLECTION,
      secret: SECRET,
      user: { id: 'x', email: 'editor@example.com' },
    })
    expect(result).toEqual({ id: DOC_ID, passwordProtected: true, title: '' })
  })

  it('allows an explicitly whitelisted user and strips hash', () => {
    const result = getPasswordGatedDoc({
      doc: lockedDoc(),
      collection: COLLECTION,
      secret: SECRET,
      user: { id: 'admin-1', roles: ['admin'] },
    })
    expect(result.title).toBe('Local API secret')
    expect(
      (result.passwordProtection as Record<string, unknown> | undefined)?.hash,
    ).toBeUndefined()
  })

  it('passes through when protection is disabled and never leaks hash', () => {
    const result = getPasswordGatedDoc({
      doc: {
        id: DOC_ID,
        title: 'Open',
        passwordProtection: { enabled: false, hash: 'scrypt-v1$x$y', version: 0 },
      },
      collection: COLLECTION,
      secret: SECRET,
    })
    expect(result.title).toBe('Open')
    expect(JSON.stringify(result).includes('hash')).toBe(false)
  })
})
