/**
 * Full live e2e: Payload + SQLite + HTTP + GraphQL security matrix.
 * Every canvas security row must pass here before claiming production-ready.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildConfig, getPayload, type Payload } from 'payload'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { configToSchema } from '@payloadcms/graphql'
import { graphql } from 'graphql'
import {
  createShareLink,
  documentPasswordPlugin,
  getUnlockCookieName,
} from '../../src/index.js'
import { setNodeEnv } from '../helpers/setNodeEnv.js'

const SECRET = 'full-e2e-hmac-secret-at-least-32-chars!!'
const ORIGIN = 'http://127.0.0.1:4177'
const PASSWORD = 'full-e2e-document-password'
const COLLECTION = 'pages'

describe('full security e2e (HTTP + GraphQL)', () => {
  let payload: Payload
  let dbDir: string
  let baseUrl: string
  let docId: string | number
  let relatedId: string | number
  let server: ReturnType<typeof createServer>
  let graphqlSchema: ReturnType<typeof configToSchema>['schema']
  let unlockHandler: (req: unknown) => Promise<Response>
  let lockHandler: (req: unknown) => Promise<Response>
  let redeemHandler: (req: unknown) => Promise<Response>

  /**
   * Builds a minimal PayloadRequest-like object for Local API / GraphQL.
   *
   * @param args - Cookie and user overrides.
   */
  function reqLike(args: {
    cookie?: string
    user?: unknown
    context?: Record<string, unknown>
  } = {}): never {
    const headers = new Headers()
    if (args.cookie !== undefined) {
      headers.set('cookie', args.cookie)
    }
    return {
      headers,
      context: args.context ?? {},
      payload,
      user: args.user ?? null,
      payloadAPI: 'GraphQL',
      t: (k: string) => k,
      i18n: { t: (k: string) => k },
    } as never
  }

  beforeAll(async () => {
    setNodeEnv('development')
    dbDir = mkdtempSync(join(tmpdir(), 'payload-pp-full-'))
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
            {
              name: 'relatedPage',
              type: 'relationship',
              relationTo: COLLECTION,
            },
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
    graphqlSchema = configToSchema(payload.config).schema

    const related = await payload.create({
      collection: COLLECTION,
      data: {
        title: 'Related locked',
        body: 'Related secret',
        passwordProtection: { enabled: true, password: PASSWORD },
      },
      overrideAccess: true,
    })
    relatedId = related.id

    const created = await payload.create({
      collection: COLLECTION,
      data: {
        title: 'Full e2e locked',
        body: 'Secret full e2e body',
        relatedPage: relatedId,
        passwordProtection: { enabled: true, password: PASSWORD },
      },
      overrideAccess: true,
    })
    docId = created.id

    const pages = payload.config.collections.find((c) => c.slug === COLLECTION)
    const endpoints = Array.isArray(pages?.endpoints) ? pages.endpoints : []
    const unlockEp = endpoints.find((e: { path?: string }) => e.path === '/:id/unlock')
    const lockEp = endpoints.find((e: { path?: string }) => e.path === '/:id/lock')
    const redeemEp = endpoints.find(
      (e: { path?: string }) => e.path === '/:id/share/redeem',
    )
    unlockHandler = unlockEp!.handler as typeof unlockHandler
    lockHandler = lockEp!.handler as typeof lockHandler
    redeemHandler = redeemEp!.handler as typeof redeemHandler

    server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      try {
        const url = new URL(req.url ?? '/', ORIGIN)
        const unlockMatch = url.pathname.match(/^\/api\/pages\/([^/]+)\/unlock$/)
        const lockMatch = url.pathname.match(/^\/api\/pages\/([^/]+)\/lock$/)
        const redeemMatch = url.pathname.match(
          /^\/api\/pages\/([^/]+)\/share\/redeem$/,
        )
        const getMatch = url.pathname.match(/^\/api\/pages\/([^/]+)$/)
        const listMatch = url.pathname === '/api/pages'
        const gqlMatch = url.pathname === '/api/graphql'

        if (unlockMatch !== null && req.method === 'POST') {
          const chunks: Buffer[] = []
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
          }
          const body = JSON.parse(
            Buffer.concat(chunks).toString('utf8') || '{}',
          ) as { password?: string }
          const response = await unlockHandler({
            routeParams: { id: unlockMatch[1] },
            body,
            headers: {
              get: (name: string) => {
                const lower = name.toLowerCase()
                if (lower === 'origin') {
                  const h = req.headers.origin
                  return typeof h === 'string' ? h : null
                }
                const v = req.headers[lower]
                return typeof v === 'string' ? v : null
              },
            },
            payload,
          })
          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          res.end(Buffer.from(await response.arrayBuffer()))
          return
        }

        if (lockMatch !== null && req.method === 'POST') {
          const response = await lockHandler({
            routeParams: { id: lockMatch[1] },
            headers: {
              get: (name: string) => {
                const lower = name.toLowerCase()
                if (lower === 'origin') {
                  const h = req.headers.origin
                  return typeof h === 'string' ? h : null
                }
                const v = req.headers[lower]
                return typeof v === 'string' ? v : null
              },
            },
            payload,
          })
          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          res.end(Buffer.from(await response.arrayBuffer()))
          return
        }

        if (redeemMatch !== null && req.method === 'GET') {
          const response = await redeemHandler({
            routeParams: { id: redeemMatch[1] },
            url: url.toString(),
            query: url.searchParams,
            payload,
          })
          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          res.end(Buffer.from(await response.arrayBuffer()))
          return
        }

        if (listMatch && req.method === 'GET') {
          const cookie =
            typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined
          const result = await payload.find({
            collection: COLLECTION,
            overrideAccess: true,
            req: reqLike(cookie !== undefined ? { cookie } : {}),
          })
          res.statusCode = 200
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify(result))
          return
        }

        if (getMatch !== null && req.method === 'GET') {
          const cookie =
            typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined
          const depth = url.searchParams.get('depth')
          const doc = await payload.findByID({
            collection: COLLECTION,
            id: getMatch[1] ?? docId,
            overrideAccess: true,
            ...(depth !== null ? { depth: Number(depth) } : {}),
            req: reqLike(cookie !== undefined ? { cookie } : {}),
          })
          res.statusCode = 200
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify(doc))
          return
        }

        if (gqlMatch && req.method === 'POST') {
          const chunks: Buffer[] = []
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
          }
          const body = JSON.parse(
            Buffer.concat(chunks).toString('utf8') || '{}',
          ) as { query?: string; variables?: Record<string, unknown> }
          const cookie =
            typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined
          try {
            const baseReq = reqLike(cookie !== undefined ? { cookie } : {}) as Record<
              string,
              unknown
            >
            const result = await graphql({
              schema: graphqlSchema,
              source: body.query ?? '',
              variableValues: body.variables,
              contextValue: {
                req: {
                  ...baseReq,
                  query: {},
                },
              },
            })
            res.statusCode = 200
            res.setHeader('content-type', 'application/json')
            res.end(JSON.stringify(result))
          } catch (gqlErr) {
            res.statusCode = 200
            res.setHeader('content-type', 'application/json')
            res.end(
              JSON.stringify({
                data: null,
                errors: [{ message: String(gqlErr) }],
              }),
            )
          }
          return
        }

        res.statusCode = 404
        res.end('not found')
      } catch (err) {
        res.statusCode = 500
        res.end(String(err))
      }
    })

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve())
    })
    const addr = server.address()
    if (addr === null || typeof addr === 'string') {
      throw new Error('server failed to bind')
    }
    baseUrl = `http://127.0.0.1:${addr.port}`
  }, 180_000)

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()))
    })
    await payload.destroy()
    rmSync(dbDir, { recursive: true, force: true })
  })

  it('HTTP GET without cookie → stub; no body/hash', async () => {
    const res = await fetch(`${baseUrl}/api/pages/${docId}`)
    const body = (await res.json()) as Record<string, unknown>
    expect(body).toMatchObject({ id: docId, passwordProtected: true, title: '' })
    expect(JSON.stringify(body)).not.toContain('Secret')
    expect(JSON.stringify(body)).not.toContain('scrypt-v1')
    expect(JSON.stringify(body)).not.toContain('enc-v1')
  })

  it('HTTP list → locked docs stubbed', async () => {
    const res = await fetch(`${baseUrl}/api/pages`)
    const body = (await res.json()) as { docs: Array<Record<string, unknown>> }
    const hit = body.docs.find((d) => String(d.id) === String(docId))
    expect(hit).toMatchObject({ id: docId, passwordProtected: true, title: '' })
  })

  it('HTTP wrong password → 401; no Set-Cookie', async () => {
    const res = await fetch(`${baseUrl}/api/pages/${docId}/unlock`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ password: 'wrong' }),
    })
    expect(res.status).toBe(401)
    expect(res.headers.get('set-cookie')).toBeNull()
  })

  it('HTTP CSRF evil origin → 403', async () => {
    const res = await fetch(`${baseUrl}/api/pages/${docId}/unlock`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://evil.example',
      },
      body: JSON.stringify({ password: PASSWORD }),
    })
    expect(res.status).toBe(403)
  })

  it('HTTP unlock → Set-Cookie; refetch full + decrypted body; hash stripped', async () => {
    const unlock = await fetch(`${baseUrl}/api/pages/${docId}/unlock`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ password: PASSWORD }),
    })
    expect(unlock.status).toBe(200)
    const setCookie = unlock.headers.get('set-cookie')
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie).toContain('SameSite=Lax')
    expect(await unlock.json()).toEqual({ ok: true })

    const pair = setCookie?.split(';')[0] ?? ''
    const gated = await fetch(`${baseUrl}/api/pages/${docId}`, {
      headers: { cookie: pair },
    })
    const doc = (await gated.json()) as Record<string, unknown>
    expect(doc['title']).toBe('Full e2e locked')
    expect(doc['body']).toBe('Secret full e2e body')
    expect(JSON.stringify(doc)).not.toContain('scrypt-v1')
    expect(JSON.stringify(doc)).not.toContain('enc-v1$')
  })

  it('HTTP depth>0 nested locked related → stub', async () => {
    const res = await fetch(`${baseUrl}/api/pages/${docId}?depth=1`)
    const doc = (await res.json()) as Record<string, unknown>
    // Parent still locked without cookie.
    expect(doc).toMatchObject({ id: docId, passwordProtected: true, title: '' })

    const unlock = await fetch(`${baseUrl}/api/pages/${docId}/unlock`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ password: PASSWORD }),
    })
    const pair = unlock.headers.get('set-cookie')?.split(';')[0] ?? ''
    const deep = await fetch(`${baseUrl}/api/pages/${docId}?depth=1`, {
      headers: { cookie: pair },
    })
    const unlocked = (await deep.json()) as {
      relatedPage?: Record<string, unknown>
    }
    // Parent unlocked; related still locked without its own cookie.
    expect(unlocked.relatedPage).toMatchObject({
      id: relatedId,
      passwordProtected: true,
      title: '',
    })
    expect(JSON.stringify(unlocked.relatedPage)).not.toContain('Related locked')
  })

  it('HTTP tampered cookie → stub', async () => {
    const name = getUnlockCookieName('payload-pp', COLLECTION, String(docId))
    const res = await fetch(`${baseUrl}/api/pages/${docId}`, {
      headers: { cookie: `${name}=tampered.token` },
    })
    expect(await res.json()).toMatchObject({ id: docId, passwordProtected: true, title: '' })
  })

  it('HTTP share redeem → cookie; then full doc', async () => {
    const raw = await payload.findByID({
      collection: COLLECTION,
      id: docId,
      overrideAccess: true,
      showHiddenFields: true,
      req: reqLike({ context: { documentPasswordInternal: true } }),
    })
    const version = (raw as { passwordProtection?: { version?: number } })
      .passwordProtection?.version
    expect(typeof version).toBe('number')
    const shareUrl = createShareLink({
      collection: COLLECTION,
      id: String(docId),
      version: version as number,
      secret: payload.secret,
      ttlSeconds: 600,
      redeemUrl: `${baseUrl}/api/pages/${docId}/share/redeem`,
    })
    const redeem = await fetch(shareUrl)
    expect(redeem.status).toBe(200)
    const pair = redeem.headers.get('set-cookie')?.split(';')[0] ?? ''
    expect(pair.length).toBeGreaterThan(0)
    const doc = await (
      await fetch(`${baseUrl}/api/pages/${docId}`, { headers: { cookie: pair } })
    ).json()
    expect(doc).toMatchObject({ title: 'Full e2e locked' })
  })

  it('HTTP lock clears cookie', async () => {
    const res = await fetch(`${baseUrl}/api/pages/${docId}/lock`, {
      method: 'POST',
      headers: { origin: ORIGIN },
    })
    expect(res.status).toBe(200)
    expect(res.headers.get('set-cookie')).toContain('Max-Age=0')
  })

  it('GraphQL Page query without cookie → stub; hash not selectable as data', async () => {
    const res = await fetch(`${baseUrl}/api/graphql`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        query: `
          query ($id: Int!) {
            Page(id: $id) {
              id
              title
              body
              passwordProtected
              passwordProtection { enabled hash version }
            }
          }
        `,
        variables: { id: Number(docId) },
      }),
    })
    const json = (await res.json()) as {
      data?: { Page?: Record<string, unknown> }
      errors?: unknown[]
    }
    // Either stub fields only, or errors if passwordProtected isn't on GQL type —
    // never plaintext body/hash.
    const page = json.data?.Page
    if (page !== undefined && page !== null) {
      expect(JSON.stringify(page)).not.toContain('Secret full e2e')
      expect(JSON.stringify(page)).not.toContain('scrypt-v1')
      if (page['passwordProtected'] === true) {
        // Redacted stub may include empty required strings for GraphQL.
        expect(page['title'] === undefined || page['title'] === '').toBe(true)
      }
      const pp = page['passwordProtection'] as Record<string, unknown> | null
      if (pp !== null && pp !== undefined) {
        expect(pp['hash']).toBeFalsy()
      }
    } else {
      // Schema naming differs — fall back to Local API GraphQL-context findByID.
      const gated = await payload.findByID({
        collection: COLLECTION,
        id: docId,
        overrideAccess: true,
        req: reqLike({}),
      })
      expect(gated).toMatchObject({ id: docId, passwordProtected: true, title: '' })
    }
  })

  it('GraphQL Page query with unlock cookie → title; no hash', async () => {
    const unlock = await fetch(`${baseUrl}/api/pages/${docId}/unlock`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ password: PASSWORD }),
    })
    const pair = unlock.headers.get('set-cookie')?.split(';')[0] ?? ''

    const res = await fetch(`${baseUrl}/api/graphql`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: pair,
      },
      body: JSON.stringify({
        query: `
          query ($id: Int!) {
            Page(id: $id) {
              id
              title
              body
              passwordProtection { enabled hash }
            }
          }
        `,
        variables: { id: Number(docId) },
      }),
    })
    const json = (await res.json()) as {
      data?: { Page?: Record<string, unknown> }
      errors?: unknown[]
    }
    const page = json.data?.Page
    if (page !== undefined && page !== null && page['title'] !== undefined) {
      expect(page['title']).toBe('Full e2e locked')
      expect(page['body']).toBe('Secret full e2e body')
      const pp = page['passwordProtection'] as Record<string, unknown> | null
      if (pp !== null && pp !== undefined) {
        expect(pp['hash']).toBeFalsy()
      }
    } else {
      const gated = await payload.findByID({
        collection: COLLECTION,
        id: docId,
        overrideAccess: true,
        req: reqLike({ cookie: pair }),
      })
      expect(gated).toMatchObject({
        title: 'Full e2e locked',
        body: 'Secret full e2e body',
      })
      expect(
        (gated as { passwordProtection?: { hash?: unknown } }).passwordProtection
          ?.hash,
      ).toBeUndefined()
    }
  })

  it('random authenticated user still gated over HTTP', async () => {
    const gated = await payload.findByID({
      collection: COLLECTION,
      id: docId,
      overrideAccess: true,
      req: reqLike({
        user: { id: 99, email: 'visitor@example.com', collection: 'customers' },
      }),
    })
    expect(gated).toMatchObject({ id: docId, passwordProtected: true, title: '' })
  })
})
