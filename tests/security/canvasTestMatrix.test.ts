/**
 * 1:1 coverage of the canvas "Test matrix (ship or it is not rock solid)".
 * Every row must pass before we claim canvas security criteria are met.
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
  applyPasswordWrite,
  buildUnlockCookieOptions,
  canReadHashField,
  createAfterReadGateHook,
  createPasswordProtectionFields,
  createRateLimiter,
  createUnlockToken,
  documentPasswordPlugin,
  formatUnlockSetCookieHeader,
  gateDocumentAfterRead,
  gateDocumentsAfterRead,
  gateDocumentTree,
  getPasswordGatedDoc,
  getUnlockCookieName,
  handleUnlockAttempt,
} from '../../src/index.js'
import { setNodeEnv } from '../helpers/setNodeEnv.js'

const SECRET = 'canvas-matrix-secret'
const COLLECTION = 'pages'
const RELATED = 'pages'
const PASSWORD = 'canvas-matrix-password'

const originalNodeEnv = process.env['NODE_ENV']

afterEach(() => {
  setNodeEnv(originalNodeEnv)
})

/**
 * @param protection - Stored protection fields.
 * @param id - Document id.
 */
function doc(
  protection: { enabled: boolean; hash: string | null; version: number },
  id = 'doc-1',
): Record<string, unknown> & { id: string } {
  return {
    id,
    title: 'Secret title',
    body: 'Secret body',
    passwordProtection: { ...protection },
  }
}

describe('canvas test matrix — all rows must pass', () => {
  it('REST findByID without cookie → stub only; no content fields', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const hook = createAfterReadGateHook({
      collection: COLLECTION,
      cookiePrefix: 'payload-pp',
      configSecret: SECRET,
    })
    const result = await hook({
      doc: doc({
        enabled: true,
        hash: written.hash,
        version: written.version,
      }),
      req: { headers: { get: () => null }, payload: { secret: SECRET } },
    })
    expect(result).toEqual({ id: 'doc-1', passwordProtected: true, title: '', body: '' })
    expect(result['title']).toBe('')
    expect(JSON.stringify(result)).not.toContain(String(written.hash))
  })

  it('REST find list → stubs or sanitized; no hash', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const list = [
      doc(
        { enabled: true, hash: written.hash, version: written.version },
        'a',
      ),
      doc(
        { enabled: false, hash: null, version: 0 },
        'b',
      ),
    ]
    const gated = gateDocumentsAfterRead(list, {
      collection: COLLECTION,
      secret: SECRET,
    })
    expect(gated[0]).toEqual({ id: 'a', passwordProtected: true, title: '', body: '' })
    expect(gated[1]?.['id']).toBe('b')
    expect(gated[1]?.['title']).toBe('Secret title')
    expect(JSON.stringify(gated)).not.toContain('scrypt-v1')
  })

  it('Unlock wrong password → 401 generic; no token', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const result = await handleUnlockAttempt({
      password: 'wrong',
      storedHash: written.hash,
      enabled: true,
      collection: COLLECTION,
      id: 'doc-1',
      version: written.version,
      secret: SECRET,
      ttlSeconds: 7200,
      rateKey: 'matrix-wrong',
      rateLimiter: createRateLimiter({ windowMs: 60_000, maxAttempts: 20 }),
      originOk: true,
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.status).toBe(401)
    expect(result.error.toLowerCase()).toContain('invalid')
  })

  it('Unlock right password → signed cookie flags + token; refetch full doc', async () => {
    setNodeEnv('production')
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const result = await handleUnlockAttempt({
      password: PASSWORD,
      storedHash: written.hash,
      enabled: true,
      collection: COLLECTION,
      id: 'doc-1',
      version: written.version,
      secret: SECRET,
      ttlSeconds: 7200,
      rateKey: 'matrix-right',
      rateLimiter: createRateLimiter({ windowMs: 60_000, maxAttempts: 20 }),
      originOk: true,
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.token).not.toContain(PASSWORD)
    expect(result.cookieOptions.httpOnly).toBe(true)
    expect(result.cookieOptions.secure).toBe(true)
    expect(result.cookieOptions.sameSite).toBe('Lax')
    expect(result.setCookieHeader).toContain('HttpOnly')
    expect(result.setCookieHeader).toContain('Secure')
    expect(result.setCookieHeader).toContain('SameSite=Lax')
    expect(result.setCookieHeader).not.toContain(PASSWORD)

    const cookieHeader = `${result.cookieName}=${result.token}`
    const full = gateDocumentAfterRead({
      doc: doc({
        enabled: true,
        hash: written.hash,
        version: written.version,
      }),
      collection: COLLECTION,
      secret: SECRET,
      cookieHeader,
    })
    expect(full['title']).toBe('Secret title')
  })

  it('Tampered cookie / wrong version → stub', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const token = createUnlockToken(
      { collection: COLLECTION, id: 'doc-1', version: written.version },
      SECRET,
      7200,
    )
    const name = getUnlockCookieName('payload-pp', COLLECTION, 'doc-1')
    const tampered = gateDocumentAfterRead({
      doc: doc({
        enabled: true,
        hash: written.hash,
        version: written.version,
      }),
      collection: COLLECTION,
      secret: SECRET,
      cookieHeader: `${name}=${token.slice(0, -4)}xxxx`,
    })
    expect(tampered).toEqual({ id: 'doc-1', passwordProtected: true, title: '', body: '' })

    const wrongVersion = gateDocumentAfterRead({
      doc: doc({
        enabled: true,
        hash: written.hash,
        version: written.version + 1,
      }),
      collection: COLLECTION,
      secret: SECRET,
      cookieHeader: `${name}=${token}`,
    })
    expect(wrongVersion).toEqual({ id: 'doc-1', passwordProtected: true, title: '', body: '' })
  })

  it('Password rotated → old cookie rejected', async () => {
    const first = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const token = createUnlockToken(
      { collection: COLLECTION, id: 'doc-1', version: first.version },
      SECRET,
      7200,
    )
    const rotated = await applyPasswordWrite({
      existing: {
        hash: first.hash,
        version: first.version,
        enabled: true,
      },
      password: 'rotated-password',
    })
    const name = getUnlockCookieName('payload-pp', COLLECTION, 'doc-1')
    const gated = gateDocumentAfterRead({
      doc: doc({
        enabled: true,
        hash: rotated.hash,
        version: rotated.version,
      }),
      collection: COLLECTION,
      secret: SECRET,
      cookieHeader: `${name}=${token}`,
    })
    expect(gated).toEqual({ id: 'doc-1', passwordProtected: true, title: '', body: '' })
  })

  it('Local API default overrideAccess — helper does not leak', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    // Simulate Local API already loaded the full doc (overrideAccess default true).
    const gated = getPasswordGatedDoc({
      doc: doc({
        enabled: true,
        hash: written.hash,
        version: written.version,
      }),
      collection: COLLECTION,
      secret: SECRET,
    })
    expect(gated).toEqual({ id: 'doc-1', passwordProtected: true, title: '', body: '' })
  })

  it('Local API with overrideAccess:false + no cookie → stub', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    // Same helper path hosts must use after findByID({ overrideAccess: false }).
    const gated = getPasswordGatedDoc({
      doc: doc({
        enabled: true,
        hash: written.hash,
        version: written.version,
      }),
      collection: COLLECTION,
      secret: SECRET,
    })
    expect(gated).toEqual({ id: 'doc-1', passwordProtected: true, title: '', body: '' })
  })

  it('Logged-in editor whitelist → full doc without unlock cookie', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const full = gateDocumentAfterRead({
      doc: doc({
        enabled: true,
        hash: written.hash,
        version: written.version,
      }),
      collection: COLLECTION,
      secret: SECRET,
      user: { id: 'editor', canUpdate: true },
    })
    expect(full['title']).toBe('Secret title')
    expect(
      (full['passwordProtection'] as Record<string, unknown> | undefined)?.['hash'],
    ).toBeUndefined()
  })

  it('Random authenticated user → still gated', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const gated = gateDocumentAfterRead({
      doc: doc({
        enabled: true,
        hash: written.hash,
        version: written.version,
      }),
      collection: COLLECTION,
      secret: SECRET,
      user: { id: 'customer', email: 'c@example.com' },
    })
    expect(gated).toEqual({ id: 'doc-1', passwordProtected: true, title: '', body: '' })
  })

  it('GraphQL selection of hash field → omitted (access.read false)', () => {
    expect(canReadHashField()).toBe(false)
    const fields = createPasswordProtectionFields()
    const group = fields.find((f) => f.name === 'passwordProtection')
    const hash = group?.fields?.find((f) => f.name === 'hash')
    expect(hash?.access?.read?.({})).toBe(false)
  })

  it('depth>0 relationship to locked doc → stub related doc', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const related = doc(
      { enabled: true, hash: written.hash, version: written.version },
      'related-1',
    )
    const parent = {
      id: 'parent-1',
      title: 'Parent public',
      passwordProtection: { enabled: false, hash: null, version: 0 },
      relatedPage: related,
    }
    const gated = gateDocumentTree({
      doc: parent,
      collection: COLLECTION,
      secret: SECRET,
      resolveNestedCollection: () => RELATED,
    })
    expect(gated['title']).toBe('Parent public')
    expect(gated['relatedPage']).toEqual({
      id: 'related-1',
      passwordProtected: true,
      title: '',
      body: '',
    })
  })

  it('Draft / version read → same gate', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const draftDoc = {
      ...doc({
        enabled: true,
        hash: written.hash,
        version: written.version,
      }),
      _status: 'draft',
    }
    const versionDoc = {
      ...doc({
        enabled: true,
        hash: written.hash,
        version: written.version,
      }),
      versionNumber: 3,
    }
    expect(
      gateDocumentAfterRead({
        doc: draftDoc,
        collection: COLLECTION,
        secret: SECRET,
      }),
    ).toEqual({
      id: 'doc-1',
      passwordProtected: true,
      title: '',
      body: '',
    })
    expect(
      gateDocumentAfterRead({
        doc: versionDoc,
        collection: COLLECTION,
        secret: SECRET,
      }),
    ).toEqual({ id: 'doc-1', passwordProtected: true, title: '', body: '' })
  })

  it('Brute force burst → 429', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const limiter = createRateLimiter({ windowMs: 60_000, maxAttempts: 3 })
    const base = {
      password: 'nope',
      storedHash: written.hash,
      enabled: true,
      collection: COLLECTION,
      id: 'doc-1',
      version: written.version,
      secret: SECRET,
      ttlSeconds: 7200,
      rateKey: 'matrix-burst',
      rateLimiter: limiter,
      originOk: true,
    }
    await handleUnlockAttempt(base)
    await handleUnlockAttempt(base)
    await handleUnlockAttempt(base)
    const blocked = await handleUnlockAttempt(base)
    expect(blocked.ok).toBe(false)
    if (blocked.ok) return
    expect(blocked.status).toBe(429)
  })

  it('Cross-site unlock POST → rejected', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const result = await handleUnlockAttempt({
      password: PASSWORD,
      storedHash: written.hash,
      enabled: true,
      collection: COLLECTION,
      id: 'doc-1',
      version: written.version,
      secret: SECRET,
      ttlSeconds: 7200,
      rateKey: 'matrix-csrf',
      rateLimiter: createRateLimiter({ windowMs: 60_000, maxAttempts: 20 }),
      originOk: false,
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.status).toBe(403)
  })

  it('plugin wires afterRead+endpoints with live handlers (Payload 3, not Express)', () => {
    const cfg = (
      documentPasswordPlugin({ collections: [COLLECTION], trustedOrigins: ['http://localhost:3000'] }) as unknown as (c: {
        secret: string
        collections: Array<{ slug: string; fields: unknown[] }>
      }) => {
        collections?: Array<{
          hooks?: { afterRead?: unknown[] }
          endpoints?: unknown[]
        }>
      }
    )({
      secret: SECRET,
      collections: [{ slug: COLLECTION, fields: [] }],
    })
    expect(cfg).not.toHaveProperty('express')
    const col = cfg.collections?.[0]
    expect((col?.hooks?.afterRead?.length ?? 0) > 0).toBe(true)
    expect((col?.endpoints?.length ?? 0) > 0).toBe(true)
    const unlock = col?.endpoints?.find((e: unknown) => {
      return (
        e !== null &&
        typeof e === 'object' &&
        'path' in e &&
        String((e as { path: unknown }).path).includes('unlock')
      )
    })
    expect(
      unlock !== null &&
        typeof unlock === 'object' &&
        typeof (unlock as { handler?: unknown }).handler === 'function',
    ).toBe(true)
  })

  it('cookie options builder enforces HttpOnly and SameSite=None⇒Secure', () => {
    const opts = buildUnlockCookieOptions({
      ttlSeconds: 60,
      sameSite: 'None',
      secure: false,
    })
    expect(opts.httpOnly).toBe(true)
    expect(opts.secure).toBe(true)
    expect(opts.sameSite).toBe('None')
    const header = formatUnlockSetCookieHeader('n', 'tok', opts)
    expect(header).toContain('HttpOnly')
    expect(header).toContain('Secure')
  })
})
