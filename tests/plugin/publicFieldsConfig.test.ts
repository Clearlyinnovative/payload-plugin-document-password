import { afterEach, describe, expect, it, vi } from 'vitest'
import { documentPasswordPlugin } from '../../src/index.js'
import { DOCUMENT_PASSWORD_CONFIG_KEY, readResolvedOptions } from '../../src/internal/resolvedOptions.js'

const O = ['https://a.test']
const cfg = () => ({ secret: 's'.repeat(32), collections: [{ slug: 'pages', fields: [{ name: 'title', type: 'text', required: true }] }] }) as never
afterEach(() => vi.restoreAllMocks())

describe('publicFields option', () => {
  it('stores publicFields and required stub fields on the resolved config', () => {
    const next = (documentPasswordPlugin({ collections: ['pages'], trustedOrigins: O, publicFields: ['slug'] }) as unknown as (c: unknown) => { custom: Record<string, unknown> })(cfg())
    expect(next.custom[DOCUMENT_PASSWORD_CONFIG_KEY]).toBeDefined()
    const resolved = readResolvedOptions({ config: next })
    expect(resolved?.publicFields).toEqual(['slug'])
    expect(resolved?.requiredStubFields.pages).toEqual([{ name: 'title', empty: '' }])
  })
  it('throws when a public field is also encrypted', () => {
    expect(() => documentPasswordPlugin({ collections: ['pages'], trustedOrigins: O, publicFields: ['slug'], encryptFields: ['slug'] })).toThrow(/both publicFields and encryptFields/)
  })
  it.each([['passwordProtection'], ['a.b'], ['']])('rejects invalid public field %j', (f) => {
    expect(() => documentPasswordPlugin({ collections: ['pages'], trustedOrigins: O, publicFields: [f] })).toThrow(/publicFields/)
  })
  it('rejects non-integer / oversized TTLs with a "positive integer" message', () => {
    expect(() => documentPasswordPlugin({ collections: ['pages'], trustedOrigins: O, tokenExpiration: 2.5 })).toThrow(/positive integer/)
    expect(() => documentPasswordPlugin({ collections: ['pages'], trustedOrigins: O, shareLinkExpiration: 0 })).toThrow(/positive integer/)
  })
  it('warns once per init when trustedOrigins is missing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    documentPasswordPlugin({ collections: ['pages'] } as never)
    expect(warn).toHaveBeenCalledTimes(1)
  })
})
