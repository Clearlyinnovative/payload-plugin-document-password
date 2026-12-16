/**
 * Live Payload 3 e2e: real SQLite DB + Local API afterRead + unlock/lock handlers.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildConfig, getPayload, type Payload } from 'payload'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import {
  documentPasswordPlugin,
  getUnlockCookieName,
  verifyUnlockToken,
} from '../../src/index.js'
import { setNodeEnv } from '../helpers/setNodeEnv.js'

const SECRET = 'live-e2e-hmac-secret-at-least-32-chars!!'
const ORIGIN = 'http://localhost:3000'
const PASSWORD = 'live-e2e-document-password'
const COLLECTION = 'pages'

/**
 * Minimal request-shaped object for Local API afterRead cookie/user tests.
 *
 * @param args - Optional cookie header and user.
 */
function localReq(args: {
  cookie?: string
  user?: unknown
  context?: Record<string, unknown>
  payload: Payload
}): never {
  const headers = new Headers()
  if (args.cookie !== undefined) {
    headers.set('cookie', args.cookie)
  }
  return {
    headers,
    context: args.context ?? {},
    payload: args.payload,
    user: args.user ?? null,
  } as never
}

describe('live Payload 3 e2e', () => {
  let payload: Payload
  let dbDir: string
  let docId: string | number
  let unlockHandler: (req: Record<string, unknown>) => Promise<Response>
  let lockHandler: (req: Record<string, unknown>) => Promise<Response>

  beforeAll(async () => {
    setNodeEnv('development')
    dbDir = mkdtempSync(join(tmpdir(), 'payload-pp-e2e-'))
    const dbUrl = `file:${join(dbDir, 'e2e.db')}`

    const config = await buildConfig({
      secret: SECRET,
      db: sqliteAdapter({
        client: { url: dbUrl },
        push: true,
      }),
      collections: [
        {
          slug: 'users',
          auth: true,
          fields: [],
        },
        {
          slug: COLLECTION,
          access: {
            read: () => true,
            create: () => true,
            update: () => true,
          },
          fields: [
            { name: 'title', type: 'text', required: true },
            { name: 'body', type: 'textarea' },
          ],
        },
      ],
      plugins: [
        documentPasswordPlugin({
          collections: [COLLECTION],
          tokenExpiration: 3600,
          trustedOrigins: [ORIGIN],
          // Payload Plugin typing is wider than our MinimalConfig transform.
        }) as never,
      ],
    })

    payload = await getPayload({ config })

    const pages = payload.config.collections.find((c) => c.slug === COLLECTION)
    const endpoints = Array.isArray(pages?.endpoints) ? pages.endpoints : []
    const unlockEp = endpoints.find(
      (e: { path?: string }) => e.path === '/:id/unlock',
    )
    const lockEp = endpoints.find(
      (e: { path?: string }) => e.path === '/:id/lock',
    )
    expect(typeof unlockEp?.handler).toBe('function')
    expect(typeof lockEp?.handler).toBe('function')
    unlockHandler = unlockEp!.handler as unknown as typeof unlockHandler
    lockHandler = lockEp!.handler as unknown as typeof lockHandler

    const created = await payload.create({
      collection: COLLECTION,
      data: {
        title: 'Embargoed launch',
        body: 'Top secret copy',
        passwordProtection: {
          enabled: true,
          password: PASSWORD,
        },
      },
      overrideAccess: true,
    })
    docId = created.id
  }, 120_000)

  afterAll(async () => {
    if (payload !== undefined) {
      await payload.destroy()
    }
    if (dbDir !== undefined) {
      rmSync(dbDir, { recursive: true, force: true })
    }
  })

  it('findByID without cookie → stub; no body/hash', async () => {
    const doc = await payload.findByID({
      collection: COLLECTION,
      id: docId,
      overrideAccess: true,
      req: localReq({ payload }),
    })

    expect(doc).toMatchObject({ id: docId, passwordProtected: true, title: '' })
    expect(JSON.stringify(doc)).not.toContain('Top secret')
    expect(JSON.stringify(doc)).not.toContain('scrypt-v1')
    expect(JSON.stringify(doc)).not.toContain(PASSWORD)
  })

  it('list find → locked docs stubbed', async () => {
    const result = await payload.find({
      collection: COLLECTION,
      overrideAccess: true,
      req: localReq({ payload }),
    })
    const hit = result.docs.find((d) => String(d.id) === String(docId))
    expect(hit).toMatchObject({ id: docId, passwordProtected: true, title: '' })
  })

  it('wrong password unlock → 401; no Set-Cookie', async () => {
    const res = await unlockHandler({
      routeParams: { id: docId },
      body: { password: 'wrong-password' },
      headers: {
        get: (name: string) => (name.toLowerCase() === 'origin' ? ORIGIN : null),
      },
      payload,
    })
    expect(res.status).toBe(401)
    expect(res.headers.get('set-cookie')).toBeNull()
  })

  it('right password → Set-Cookie; refetch full doc; hash stripped', async () => {
    const res = await unlockHandler({
      routeParams: { id: docId },
      body: { password: PASSWORD },
      headers: {
        get: (name: string) => (name.toLowerCase() === 'origin' ? ORIGIN : null),
      },
      payload,
    })
    expect(res.status).toBe(200)
    const setCookie = res.headers.get('set-cookie')
    expect(setCookie).toBeTruthy()
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie).toContain('SameSite=Lax')
    expect(setCookie).not.toContain(PASSWORD)

    const body = (await res.json()) as Record<string, unknown>
    expect(body).toEqual({ ok: true })
    expect(body).not.toHaveProperty('token')
    expect(JSON.stringify(body)).not.toContain('Top secret')
    expect(JSON.stringify(body)).not.toContain('scrypt-v1')

    const cookieName = getUnlockCookieName('payload-pp', COLLECTION, String(docId))
    // Set-Cookie name=value; attrs — value may contain characters; join after first '='.
    const firstPair = setCookie?.split(';')[0] ?? ''
    const eq = firstPair.indexOf('=')
    const rawName = eq > 0 ? decodeURIComponent(firstPair.slice(0, eq)) : ''
    const token = eq > 0 ? decodeURIComponent(firstPair.slice(eq + 1)) : ''
    expect(rawName).toBe(cookieName)

    const raw = await payload.findByID({
      collection: COLLECTION,
      id: docId,
      overrideAccess: true,
      showHiddenFields: true,
      req: localReq({
        payload,
        context: { documentPasswordInternal: true },
      }),
    })
    const version = (raw as { passwordProtection?: { version?: number } })
      .passwordProtection?.version
    expect(typeof version).toBe('number')
    // Payload may transform config.secret at boot — verify with the runtime secret.
    expect(
      verifyUnlockToken(token, payload.secret, {
        collection: COLLECTION,
        id: String(docId),
        version: version as number,
      }),
    ).toBe(true)

    const unlocked = await payload.findByID({
      collection: COLLECTION,
      id: docId,
      overrideAccess: true,
      req: localReq({
        payload,
        cookie: `${cookieName}=${token}`,
      }),
    })
    expect(unlocked).toMatchObject({
      id: docId,
      title: 'Embargoed launch',
      body: 'Top secret copy',
    })
    expect(
      (unlocked as { passwordProtection?: { hash?: unknown } }).passwordProtection
        ?.hash,
    ).toBeUndefined()
    expect(JSON.stringify(unlocked)).not.toContain('scrypt-v1')
    expect(token.length).toBeGreaterThan(0)
  })

  it('tampered cookie → stub again', async () => {
    const cookieName = getUnlockCookieName('payload-pp', COLLECTION, String(docId))
    const gated = await payload.findByID({
      collection: COLLECTION,
      id: docId,
      overrideAccess: true,
      req: localReq({
        payload,
        cookie: `${cookieName}=tampered.token.value`,
      }),
    })
    expect(gated).toMatchObject({ id: docId, passwordProtected: true, title: '' })
  })

  it('password rotate → old cookie rejected', async () => {
    const unlockRes = await unlockHandler({
      routeParams: { id: docId },
      body: { password: PASSWORD },
      headers: {
        get: (name: string) => (name.toLowerCase() === 'origin' ? ORIGIN : null),
      },
      payload,
    })
    const setCookie = unlockRes.headers.get('set-cookie') ?? ''
    const cookieName = getUnlockCookieName('payload-pp', COLLECTION, String(docId))
    const parts = setCookie.split(';')[0]?.split('=') ?? []
    const oldToken = parts[1] ? decodeURIComponent(parts[1]) : ''

    await payload.update({
      collection: COLLECTION,
      id: docId,
      data: {
        passwordProtection: {
          enabled: true,
          password: 'rotated-live-password',
        },
      },
      overrideAccess: true,
    })

    const gated = await payload.findByID({
      collection: COLLECTION,
      id: docId,
      overrideAccess: true,
      req: localReq({
        payload,
        cookie: `${cookieName}=${oldToken}`,
      }),
    })
    expect(gated).toMatchObject({ id: docId, passwordProtected: true, title: '' })

    await payload.update({
      collection: COLLECTION,
      id: docId,
      data: {
        passwordProtection: {
          enabled: true,
          password: PASSWORD,
        },
      },
      overrideAccess: true,
    })
  })

  it('cross-origin unlock → 403', async () => {
    const res = await unlockHandler({
      routeParams: { id: docId },
      body: { password: PASSWORD },
      headers: {
        get: (name: string) =>
          name.toLowerCase() === 'origin' ? 'https://evil.example' : null,
      },
      payload,
    })
    expect(res.status).toBe(403)
  })

  it('lock clears cookie', async () => {
    const res = await lockHandler({
      routeParams: { id: docId },
      headers: {
        get: (name: string) =>
          name.toLowerCase() === 'origin' ? ORIGIN : null,
      },
      payload,
    })
    expect(res.status).toBe(200)
    const setCookie = res.headers.get('set-cookie')
    expect(setCookie).toContain('Max-Age=0')
    expect(setCookie).toContain('HttpOnly')
  })

  it('random authenticated user still gated', async () => {
    const gated = await payload.findByID({
      collection: COLLECTION,
      id: docId,
      overrideAccess: true,
      req: localReq({
        payload,
        // Public auth collection — not Payload admin `users`.
        user: { id: 99, email: 'visitor@example.com', collection: 'customers' },
      }),
    })
    expect(gated).toMatchObject({ id: docId, passwordProtected: true, title: '' })
  })
})
