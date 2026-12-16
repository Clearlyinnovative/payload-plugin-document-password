import { describe, expect, it } from 'vitest'
import {
  createUnlockToken,
  getUnlockCookieName,
  verifyUnlockToken,
} from '../../src/crypto/token.js'

const SECRET = 'test-hmac-secret-key-do-not-use-in-prod'
const SAMPLE_PASSWORD = 'SuperSecretDocumentPassword!99'

describe('createUnlockToken / verifyUnlockToken', () => {
  const input = { collection: 'posts', id: 'doc-42', version: 3 }
  const ttlSeconds = 3600
  const nowSeconds = 1_700_000_000

  it('creates a token that verifies successfully', () => {
    const token = createUnlockToken(input, SECRET, ttlSeconds, nowSeconds)
    expect(typeof token).toBe('string')
    expect(token.length).toBeGreaterThan(0)
    expect(verifyUnlockToken(token, SECRET, input, nowSeconds)).toBe(true)
  })

  it('rejects a tampered token', () => {
    const token = createUnlockToken(input, SECRET, ttlSeconds, nowSeconds)
    const parts = token.split('.')
    expect(parts.length).toBeGreaterThanOrEqual(2)
    const payload = parts[0] ?? ''
    const sig = parts[1] ?? ''
    // Flip one character in the signature (or payload) to break integrity.
    const flipped =
      sig.length > 0
        ? `${sig.slice(0, -1)}${sig.endsWith('A') ? 'B' : 'A'}`
        : 'AAAA'
    const tampered = `${payload}.${flipped}`
    expect(verifyUnlockToken(tampered, SECRET, input, nowSeconds)).toBe(false)
  })

  it('rejects an expired token', () => {
    const token = createUnlockToken(input, SECRET, ttlSeconds, nowSeconds)
    const afterExpiry = nowSeconds + ttlSeconds + 1
    expect(verifyUnlockToken(token, SECRET, input, afterExpiry)).toBe(false)
  })

  it('rejects a token when version does not match', () => {
    const token = createUnlockToken(input, SECRET, ttlSeconds, nowSeconds)
    expect(
      verifyUnlockToken(
        token,
        SECRET,
        { collection: input.collection, id: input.id, version: input.version + 1 },
        nowSeconds,
      ),
    ).toBe(false)
  })

  it('rejects a token when collection or id does not match', () => {
    const token = createUnlockToken(input, SECRET, ttlSeconds, nowSeconds)
    expect(
      verifyUnlockToken(
        token,
        SECRET,
        { collection: 'pages', id: input.id, version: input.version },
        nowSeconds,
      ),
    ).toBe(false)
    expect(
      verifyUnlockToken(
        token,
        SECRET,
        { collection: input.collection, id: 'other-id', version: input.version },
        nowSeconds,
      ),
    ).toBe(false)
  })

  it('rejects a token signed with a different secret', () => {
    const token = createUnlockToken(input, SECRET, ttlSeconds, nowSeconds)
    expect(verifyUnlockToken(token, 'wrong-secret', input, nowSeconds)).toBe(false)
  })

  it('returns false for malformed tokens without throwing', () => {
    expect(verifyUnlockToken('', SECRET, input, nowSeconds)).toBe(false)
    expect(verifyUnlockToken('not-a-token', SECRET, input, nowSeconds)).toBe(false)
    expect(verifyUnlockToken('only.one', SECRET, input, nowSeconds)).toBe(false)
    expect(verifyUnlockToken('a.b.c.d', SECRET, input, nowSeconds)).toBe(false)
  })

  it('token string does not contain sample password plaintext', () => {
    const token = createUnlockToken(input, SECRET, ttlSeconds, nowSeconds)
    expect(token.includes(SAMPLE_PASSWORD)).toBe(false)
    // Also ensure we never bake a password-like claim into the opaque value via UTF-8 decode.
    const decoded = Buffer.from(token.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString(
      'utf8',
    )
    expect(decoded.includes(SAMPLE_PASSWORD)).toBe(false)
  })
})

describe('getUnlockCookieName', () => {
  it('includes prefix, collection, and id and is stable', () => {
    const a = getUnlockCookieName('payload-pp', 'posts', 'doc-42')
    const b = getUnlockCookieName('payload-pp', 'posts', 'doc-42')
    expect(a).toBe(b)
    expect(a).toContain('payload-pp')
    expect(a).toContain('posts')
    expect(a).toContain('doc-42')
  })

  it('scopes names per collection and id', () => {
    const base = getUnlockCookieName('payload-pp', 'posts', 'doc-42')
    const otherCollection = getUnlockCookieName('payload-pp', 'pages', 'doc-42')
    const otherId = getUnlockCookieName('payload-pp', 'posts', 'doc-99')
    expect(otherCollection).not.toBe(base)
    expect(otherId).not.toBe(base)
  })
})

describe('signature encoding is canonical (no malleable tokens)', () => {
  it('rejects every non-canonical spelling of a valid signature', () => {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
    const input = { collection: 'pages', id: '42', version: 3 }
    const now = 1_700_000_000
    const token = createUnlockToken(input, 'canonical-test-secret-0123456789abcdef', 600, now)
    const [payload, sig] = token.split('.') as [string, string]
    const last = alphabet.indexOf(sig.slice(-1))
    // 32-byte MAC → 43 chars; the last char's low 2 bits are unused padding.
    let variants = 0
    for (let pad = 1; pad < 4; pad++) {
      const alt = `${payload}.${sig.slice(0, -1)}${alphabet[(last & ~3) | ((last + pad) & 3)]}`
      expect(alt).not.toBe(token)
      expect(verifyUnlockToken(alt, 'canonical-test-secret-0123456789abcdef', input, now)).toBe(false)
      variants++
    }
    expect(variants).toBe(3)
    expect(verifyUnlockToken(token, 'canonical-test-secret-0123456789abcdef', input, now)).toBe(true)
  })
})
