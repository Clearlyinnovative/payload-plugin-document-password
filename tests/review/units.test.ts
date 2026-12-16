/**
 * Review regression suite — unit-level findings.
 * MEDIUM-7 (unknown collection slug), LOW-6 (TTL bound), LOW-7 (clear-cookie
 * helper signature), LOW-8 (admin password inputs labelled).
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  createShareLink,
  createUnlockToken,
  documentPasswordPlugin,
  formatClearUnlockSetCookieHeader,
} from '../../src/index.js'
import { setNodeEnv } from '../helpers/setNodeEnv.js'

describe('MEDIUM-7 unknown collection slug', () => {
  it('throws when a listed collection does not exist in the config', () => {
    setNodeEnv('development')
    const plugin = documentPasswordPlugin({ collections: ['nope'], trustedOrigins: ['https://x.test'] })
    expect(() => plugin({ collections: [{ slug: 'pages', fields: [] }] } as never)).toThrow(/nope/)
  })
  it('accepts known slugs', () => {
    const plugin = documentPasswordPlugin({ collections: ['pages'], trustedOrigins: ['https://x.test'] })
    expect(() => plugin({ collections: [{ slug: 'pages', fields: [] }] } as never)).not.toThrow()
  })
})

describe('LOW-6 TTL upper bound', () => {
  it('createShareLink rejects lifetimes over 30 days', () => {
    expect(() =>
      createShareLink({ collection: 'pages', id: '1', version: 1, secret: 's'.repeat(32), ttlSeconds: 1e12, redeemUrl: '/r' }),
    ).toThrow()
    expect(() =>
      createShareLink({ collection: 'pages', id: '1', version: 1, secret: 's'.repeat(32), ttlSeconds: 30 * 86400 + 1, redeemUrl: '/r' }),
    ).toThrow()
    expect(() =>
      createShareLink({ collection: 'pages', id: '1', version: 1, secret: 's'.repeat(32), ttlSeconds: 30 * 86400, redeemUrl: '/r' }),
    ).not.toThrow()
  })
  it('createUnlockToken rejects lifetimes over 30 days', () => {
    expect(() => createUnlockToken({ collection: 'pages', id: '1', version: 1 }, 's'.repeat(32), 1e12)).toThrow()
  })
  it('plugin rejects tokenExpiration over 30 days', () => {
    expect(() => documentPasswordPlugin({ collections: ['pages'], trustedOrigins: ['https://x.test'], tokenExpiration: 1e9 })).toThrow()
  })
})

describe('LOW-7 formatClearUnlockSetCookieHeader(name)', () => {
  it('works with the documented single argument', () => {
    setNodeEnv('development')
    const h = formatClearUnlockSetCookieHeader('payload-pp.pages.1')
    expect(h).toMatch(/^payload-pp\.pages\.1=;/)
    expect(h).toMatch(/Max-Age=0/)
    expect(h).toMatch(/HttpOnly/)
  })
})

describe('LOW-8 admin password inputs have accessible names', () => {
  it('each password input is associated with a label (htmlFor/id or aria-label)', () => {
    const src = readFileSync(new URL('../../src/admin/PasswordProtectionAdmin.tsx', import.meta.url), 'utf8')
    const inputs = src.match(/<input[\s\S]*?\/>/g) ?? []
    const pw = inputs.filter((i) => /type=["{']?password/.test(i))
    expect(pw.length).toBeGreaterThanOrEqual(2)
    for (const i of pw) {
      expect(/aria-label=|id=\{|id="/.test(i), i).toBe(true)
    }
    if (pw.some((i) => /id=/.test(i))) expect(src).toMatch(/htmlFor=/)
  })
})
