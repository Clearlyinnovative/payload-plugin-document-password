import { describe, expect, it } from 'vitest'
import {
  assertFiniteNumber,
  assertNonEmptyString,
  assertPlainObject,
  assertStringArray,
} from '../../src/internal/assert.js'
import { getUnlockCookieName } from '../../src/crypto/token.js'
import { buildUnlockCookieOptions } from '../../src/cookies/setCookie.js'
import { gateDocumentAfterRead } from '../../src/hooks/afterReadGate.js'

describe('param checks', () => {
  it('assert helpers reject bad input', () => {
    expect(() => assertNonEmptyString('', 'secret')).toThrow(/secret/)
    expect(() => assertFiniteNumber(-1, 'ttl', { positive: true })).toThrow(/ttl/)
    expect(() => assertPlainObject(null, 'doc')).toThrow(/doc/)
    expect(() => assertStringArray(['ok', ''], 'fields')).toThrow(/fields\[1\]/)
  })

  it('public APIs throw on empty cookie name parts', () => {
    expect(() => getUnlockCookieName('', 'pages', '1')).toThrow(/prefix/)
    expect(() => buildUnlockCookieOptions({ ttlSeconds: 1.5 })).toThrow(/ttlSeconds/)
  })

  it('gateDocumentAfterRead requires doc.id and collection', () => {
    expect(() =>
      gateDocumentAfterRead({
        doc: { title: 'x' } as never,
        collection: 'pages',
        secret: 's',
      }),
    ).toThrow(/doc\.id/)
  })
})
