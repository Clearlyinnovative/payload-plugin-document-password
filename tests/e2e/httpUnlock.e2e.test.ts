/**
 * HTTP-level e2e: Node http server → unlock handler → gated findByID.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildConfig, getPayload, type Payload } from 'payload'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { documentPasswordPlugin, getUnlockCookieName } from '../../src/index.js'
import { setNodeEnv } from '../helpers/setNodeEnv.js'

const SECRET = 'http-e2e-hmac-secret-at-least-32-chars!!!'
const ORIGIN = 'http://127.0.0.1:4173'
const PASSWORD = 'http-e2e-password'
const COLLECTION = 'pages'

describe('HTTP unlock e2e', () => {
  let payload: Payload
  let dbDir: string
  let baseUrl: string
  let docId: string | number
  let server: ReturnType<typeof createServer>

  beforeAll(async () => {
    setNodeEnv('development')
    dbDir = mkdtempSync(join(tmpdir(), 'payload-pp-http-'))
    const config = await buildConfig({
      secret: SECRET,
      db: sqliteAdapter({
        client: { url: `file:${join(dbDir, 'e2e.db')}` },
        push: true,
      }),
      collections: [
        { slug: 'users', auth: true, fields: [] },
        {
          slug: COLLECTION,
          access: { read: () => true, create: () => true, update: () => true },
          fields: [
            { name: 'title', type: 'text', required: true },
            { name: 'body', type: 'textarea' },
          ],
        },
      ],
      plugins: [
        documentPasswordPlugin({
          collections: [COLLECTION],
          trustedOrigins: [ORIGIN],
          enableShareLinks: true,
          encryptFields: ['body'],
        }) as never,
      ],
    })
    payload = await getPayload({ config })
    const created = await payload.create({
      collection: COLLECTION,
      data: {
        title: 'HTTP locked',
        body: 'Secret HTTP body',
        passwordProtection: { enabled: true, password: PASSWORD },
      },
      overrideAccess: true,
    })
    docId = created.id

    const pages = payload.config.collections.find((c) => c.slug === COLLECTION)
    const endpoints = Array.isArray(pages?.endpoints) ? pages.endpoints : []
    const unlockEp = endpoints.find((e: { path?: string }) => e.path === '/:id/unlock')
    const redeemEp = endpoints.find(
      (e: { path?: string }) => e.path === '/:id/share/redeem',
    )
    expect(typeof unlockEp?.handler).toBe('function')
    expect(typeof redeemEp?.handler).toBe('function')

    server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      const url = new URL(req.url ?? '/', ORIGIN)
      const unlockMatch = url.pathname.match(/^\/api\/pages\/([^/]+)\/unlock$/)
      const getMatch = url.pathname.match(/^\/api\/pages\/([^/]+)$/)
      const redeemMatch = url.pathname.match(/^\/api\/pages\/([^/]+)\/share\/redeem$/)

      if (unlockMatch !== null && req.method === 'POST') {
        const chunks: Buffer[] = []
        for await (const chunk of req) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
        }
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as {
          password?: string
        }
        const response = await (
          unlockEp!.handler as (r: unknown) => Promise<Response>
        )({
          routeParams: { id: unlockMatch[1] },
          body,
          headers: {
            get: (name: string) => {
              if (name.toLowerCase() === 'origin') return ORIGIN
              return req.headers[name.toLowerCase()] ?? null
            },
          },
          payload,
        })
        res.statusCode = response.status
        response.headers.forEach((value, key) => {
          res.setHeader(key, value)
        })
        res.end(Buffer.from(await response.arrayBuffer()))
        return
      }

      if (redeemMatch !== null && req.method === 'GET') {
        const response = await (
          redeemEp!.handler as (r: unknown) => Promise<Response>
        )({
          routeParams: { id: redeemMatch[1] },
          url: url.toString(),
          query: url.searchParams,
          payload,
        })
        res.statusCode = response.status
        response.headers.forEach((value, key) => {
          res.setHeader(key, value)
        })
        res.end(Buffer.from(await response.arrayBuffer()))
        return
      }

      if (getMatch !== null && req.method === 'GET') {
        const cookie = req.headers.cookie
        const doc = await payload.findByID({
          collection: COLLECTION,
          id: getMatch[1] ?? docId,
          overrideAccess: true,
          req: {
            headers: new Headers(
              cookie !== undefined ? { cookie } : undefined,
            ),
            context: {},
            payload,
            user: null,
          } as never,
        })
        res.statusCode = 200
        res.setHeader('content-type', 'application/json')
        res.end(JSON.stringify(doc))
        return
      }

      res.statusCode = 404
      res.end('not found')
    })

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve())
    })
    const addr = server.address()
    if (addr === null || typeof addr === 'string') {
      throw new Error('server failed to bind')
    }
    baseUrl = `http://127.0.0.1:${addr.port}`
  }, 120_000)

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()))
    })
    await payload.destroy()
    rmSync(dbDir, { recursive: true, force: true })
  })

  it('GET without cookie → stub over HTTP', async () => {
    const res = await fetch(`${baseUrl}/api/pages/${docId}`)
    const body = (await res.json()) as Record<string, unknown>
    expect(body).toMatchObject({ id: docId, passwordProtected: true, title: '' })
  })

  it('POST unlock then GET with cookie → full doc; body decrypted', async () => {
    const unlock = await fetch(`${baseUrl}/api/pages/${docId}/unlock`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ORIGIN,
      },
      body: JSON.stringify({ password: PASSWORD }),
    })
    expect(unlock.status).toBe(200)
    const setCookie = unlock.headers.get('set-cookie')
    expect(setCookie).toContain('HttpOnly')
    const cookieName = getUnlockCookieName('payload-pp', COLLECTION, String(docId))
    const pair = setCookie?.split(';')[0] ?? ''
    expect(pair.startsWith(cookieName) || decodeURIComponent(pair).startsWith(cookieName)).toBe(
      true,
    )

    const gated = await fetch(`${baseUrl}/api/pages/${docId}`, {
      headers: { cookie: pair },
    })
    const doc = (await gated.json()) as Record<string, unknown>
    expect(doc['title']).toBe('HTTP locked')
    expect(doc['body']).toBe('Secret HTTP body')
    expect(JSON.stringify(doc)).not.toContain('enc-v1$')
    expect(JSON.stringify(doc)).not.toContain('scrypt-v1')
  })
})
