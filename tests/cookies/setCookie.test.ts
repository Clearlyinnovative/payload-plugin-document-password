import { afterEach, describe, expect, it } from 'vitest'
import {
  buildUnlockCookieOptions,
  formatClearUnlockSetCookieHeader,
  formatUnlockSetCookieHeader,
} from '../../src/cookies/setCookie.js'
import { setNodeEnv } from '../helpers/setNodeEnv.js'

const originalNodeEnv = process.env['NODE_ENV']

afterEach(() => {
  setNodeEnv(originalNodeEnv)
})

describe('unlock Set-Cookie helpers', () => {
  it('defaults to HttpOnly + Lax; Secure in production', () => {
    setNodeEnv('production')
    const opts = buildUnlockCookieOptions({ ttlSeconds: 120 })
    expect(opts).toEqual({
      maxAge: 120,
      httpOnly: true,
      secure: true,
      sameSite: 'Lax',
      path: '/',
    })
  })

  it('formats Set-Cookie without embedding a password-looking value as the name', () => {
    const opts = buildUnlockCookieOptions({ ttlSeconds: 10, secure: true })
    const header = formatUnlockSetCookieHeader('payload-pp_pages_1', 'token.sig', opts)
    expect(header).toContain('HttpOnly')
    expect(header).toContain('Secure')
    expect(header).toContain('SameSite=Lax')
    expect(header).toContain('Max-Age=10')
    const clear = formatClearUnlockSetCookieHeader('payload-pp_pages_1', opts)
    expect(clear).toContain('Max-Age=0')
  })
})
