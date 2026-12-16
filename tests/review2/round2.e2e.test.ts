/**
 * Round-2 regression suite for docs-review-0.1.1.md (independent re-review).
 * Each `it` names its finding id. Drives Payload's real REST router
 * (`handleEndpoints`), GraphQL schema and the public helpers.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  buildConfig,
  createPayloadRequest,
  getPayload,
  handleEndpoints,
  type Payload,
  type SanitizedConfig,
} from 'payload'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { configToSchema } from '@payloadcms/graphql'
import {
  createMemoryRateLimiter,
  createWhitelistUsers,
  documentPasswordPlugin,
  findPasswordGated,
  findPasswordGatedByID,
} from '../../src/index.js'
import { setNodeEnv } from '../helpers/setNodeEnv.js'

const { graphql } = createRequire(import.meta.url)('graphql') as typeof import('graphql')

const SECRET = 'round2-hmac-secret-at-least-32-characters!'
const ORIGIN = 'http://localhost:3300'
const BASE = 'http://localhost:3300'
const PW = 'round2-password-1'
const ADMIN = { email: 'admin@example.test', password: 'admin-test-pw-123' }
const EDITOR = { email: 'editor@example.test', password: 'editor-test-pw-123' }
const CUSTOMER = { email: 'cust@example.test', password: 'cust-test-pw-123' }

type Json = Record<string, unknown>
const LEAK = /R2-SECRET|R2-EMBARGO|R2-V1-SECRET/

describe('round 2 — docs-review-0.1.1 findings', () => {
  let payload: Payload
  let config: SanitizedConfig
  let dbDir: string
  let adminToken = ''
  let editorToken = ''
  let customerToken = ''
  let editorUser: Json = {}
  const limiter = createMemoryRateLimiter({ windowMs: 60_000, maxAttempts: 5 })
  const ids = {} as Record<'public' | 'locked' | 'slugged' | 'clearMe' | 'post', string | number>

  async function api(
    method: string,
    path: string,
    init: { headers?: Record<string, string>; body?: unknown } = {},
  ): Promise<{ status: number; json: Json; text: string; headers: Headers; setCookie: string[] }> {
    const headers = new Headers(init.headers ?? {})
    if (init.body !== undefined && !headers.has('content-type')) headers.set('content-type', 'application/json')
    const request = new Request(`${BASE}${path}`, {
      method,
      headers,
      body: init.body === undefined ? null : JSON.stringify(init.body),
    })
    const res = await handleEndpoints({ config, request })
    const text = await res.text()
    let json: Json = {}
    try {
      json = text ? (JSON.parse(text) as Json) : {}
    } catch {
      json = { raw: text }
    }
    const setCookie = (res.headers as Headers & { getSetCookie: () => string[] }).getSetCookie()
    return { status: res.status, json, text, headers: res.headers, setCookie }
  }
  const auth = (t: string) => ({ authorization: `JWT ${t}` })

  async function gql(query: string, headers: Record<string, string> = {}) {
    const { schema } = configToSchema(config)
    const request = new Request(`${BASE}/api/graphql`, { method: 'POST', headers })
    const req = await createPayloadRequest({ config, request })
    return graphql({ schema, source: query, contextValue: { req, headers: {} } })
  }

  async function unlockPair(id: string | number): Promise<string> {
    const r = await api('POST', `/api/pages/${id}/unlock`, { headers: { origin: ORIGIN }, body: { password: PW } })
    return r.setCookie.map((c) => c.split(';')[0] ?? '').find((c) => c.startsWith('payload-pp.')) ?? ''
  }

  beforeAll(async () => {
    setNodeEnv('development')
    dbDir = mkdtempSync(join(tmpdir(), 'payload-pp-round2-'))
    config = await buildConfig({
      secret: SECRET,
      admin: { user: 'users' },
      db: sqliteAdapter({ client: { url: `file:${join(dbDir, 'r2.db')}` }, push: true }),
      collections: [
        { slug: 'users', auth: true, fields: [] },
        // Editors are NOT privileged by the default policy (not the admin
        // collection, no admin role); only the plugin's whitelist grants them.
        { slug: 'editors', auth: true, fields: [] },
        {
          slug: 'customers',
          auth: true,
          access: { create: () => true, read: () => true },
          fields: [],
        },
        {
          slug: 'pages',
          // Default update/create access: any authenticated user (Payload default).
          access: { read: () => true, readVersions: () => true },
          versions: { drafts: true },
          fields: [
            { name: 'title', type: 'text', required: true },
            { name: 'slug', type: 'text' },
            { name: 'body', type: 'textarea' },
            { name: 'embargoNotes', type: 'text' },
            { name: 'views', type: 'number' },
            { name: 'publishedAt', type: 'date' },
          ],
        },
        {
          slug: 'posts',
          access: { read: () => true },
          fields: [
            { name: 'title', type: 'text' },
            { name: 'page', type: 'relationship', relationTo: 'pages' },
          ],
        },
      ],
      plugins: [
        documentPasswordPlugin({
          collections: ['pages'],
          trustedOrigins: [ORIGIN],
          encryptFields: ['embargoNotes'],
          publicFields: ['slug'],
          rateLimiter: limiter,
          whitelistUsers: createWhitelistUsers(
            ({ user }) => (user as { collection?: string } | null)?.collection === 'editors',
          ),
        }),
      ],
    })
    payload = await getPayload({ config })
    await payload.create({ collection: 'users', data: ADMIN as never, overrideAccess: true })
    await payload.create({ collection: 'editors', data: EDITOR as never, overrideAccess: true })
    await payload.create({ collection: 'customers', data: CUSTOMER as never, overrideAccess: true })
    adminToken = (await payload.login({ collection: 'users', data: ADMIN })).token ?? ''
    const ed = await payload.login({ collection: 'editors', data: EDITOR })
    editorToken = ed.token ?? ''
    editorUser = { ...(ed.user as Json), collection: 'editors' }
    customerToken = (await payload.login({ collection: 'customers', data: CUSTOMER })).token ?? ''

    const mk = async (data: Json) =>
      (await payload.create({ collection: 'pages', data: { _status: 'published', ...data } as never, overrideAccess: true })).id
    ids.public = await mk({ title: 'Public', slug: 'public', body: 'public body', publishedAt: '2026-01-01T00:00:00.000Z' })
    ids.locked = await mk({
      title: 'Locked',
      slug: 'locked-slug',
      body: 'R2-V1-SECRET body',
      embargoNotes: 'R2-EMBARGO note',
      views: 7,
      publishedAt: '2026-02-02T00:00:00.000Z',
      passwordProtection: { password: PW },
    })
    // Second version of the locked doc so findVersions has history.
    await payload.update({ collection: 'pages', id: ids.locked, data: { body: 'R2-SECRET body v2', _status: 'published' } as never, overrideAccess: true })
    ids.slugged = await mk({ title: 'Slugged', slug: 'about', body: 'R2-SECRET about', passwordProtection: { password: PW } })
    ids.clearMe = await mk({ title: 'ClearMe', slug: 'clear-me', body: 'R2-SECRET clear', passwordProtection: { password: PW } })
    ids.post = (await payload.create({ collection: 'posts', data: { title: 'p', page: ids.locked } as never, overrideAccess: true })).id
  }, 120_000)

  afterAll(async () => {
    await payload?.destroy?.()
    rmSync(dbDir, { recursive: true, force: true })
  })

  describe('H-1 versions', () => {
    it('anonymous version list answers 200 without leaking locked content', async () => {
      const r = await api('GET', '/api/pages/versions?limit=50')
      expect(r.status, r.text).toBe(200)
      expect(r.text).not.toMatch(LEAK)
      expect(((r.json.docs as Json[]) ?? []).length).toBeGreaterThan(0)
    })
    it('anonymous single version answers 200 without leaking', async () => {
      const list = await payload.findVersions({ collection: 'pages', where: { parent: { equals: ids.locked } }, overrideAccess: true, context: { documentPasswordInternal: true } })
      const vid = (list.docs[0] as Json).id
      const r = await api('GET', `/api/pages/versions/${vid}`)
      expect(r.status, r.text).toBe(200)
      expect(r.text).not.toMatch(LEAK)
    })
    it('privileged users read full version history (admin and whitelisted editor)', async () => {
      for (const t of [adminToken, editorToken]) {
        const r = await api('GET', `/api/pages/versions?where[parent][equals]=${ids.locked}&limit=50`, { headers: auth(t) })
        expect(r.status, r.text).toBe(200)
        expect(r.text).toMatch(/R2-V1-SECRET/)
        expect(r.text).toMatch(/R2-EMBARGO note/)
      }
    })
    it('anonymous version where on content is rejected the same way for hit and miss (no 500, no oracle)', async () => {
      const hit = await api('GET', '/api/pages/versions?where[version.body][like]=R2-V1-SECRET')
      const miss = await api('GET', '/api/pages/versions?where[version.body][like]=R2-NOPE')
      expect(hit.status).toBeLessThan(500)
      expect(hit.status).toBe(miss.status)
      expect(hit.text.replace(/R2-V1-SECRET|R2-NOPE/g, '')).toBe(miss.text.replace(/R2-V1-SECRET|R2-NOPE/g, ''))
      const byParent = await api('GET', `/api/pages/versions?where[parent][equals]=${ids.locked}`)
      expect(byParent.status, byParent.text).toBe(200)
    })
    it('GraphQL versions query works for anonymous (no errors, no leak) and admin (full)', async () => {
      const anon = await gql('{ versionsPages(limit: 50) { docs { id parent { id } version { title body } } } }')
      expect(anon.errors, JSON.stringify(anon.errors)).toBeUndefined()
      expect(JSON.stringify(anon.data)).not.toMatch(LEAK)
      const admin = await gql('{ versionsPages(limit: 50) { docs { id version { body } } } }', auth(adminToken))
      expect(admin.errors, JSON.stringify(admin.errors)).toBeUndefined()
      expect(JSON.stringify(admin.data)).toMatch(/R2-V1-SECRET/)
    })
  })

  describe('H-2 / D-3 gated helpers', () => {
    it('findPasswordGatedByID decrypts encryptFields for an unlocked reader', async () => {
      const pair = await unlockPair(ids.locked)
      const doc = (await findPasswordGatedByID({ payload, collection: 'pages', id: ids.locked, cookies: pair })) as Json
      expect(doc.passwordProtected).not.toBe(true)
      expect(doc.embargoNotes).toBe('R2-EMBARGO note')
    })
    it('findPasswordGated (list) decrypts unlocked docs and stubs locked ones', async () => {
      const pair = await unlockPair(ids.locked)
      const res = await findPasswordGated({ payload, collection: 'pages', cookies: pair, where: { slug: { in: ['locked-slug', 'about'] } } } as never)
      const docs = (res as { docs: Json[] }).docs
      const locked = docs.find((d) => String(d.id) === String(ids.locked))
      const about = docs.find((d) => String(d.id) === String(ids.slugged))
      expect(locked?.embargoNotes).toBe('R2-EMBARGO note')
      expect(about?.passwordProtected).toBe(true)
      expect(JSON.stringify(about)).not.toMatch(LEAK)
    })
    it('helpers apply the plugin-configured whitelistUsers without it being passed again', async () => {
      const doc = (await findPasswordGatedByID({ payload, collection: 'pages', id: ids.slugged, user: editorUser })) as Json
      expect(doc.passwordProtected).not.toBe(true)
      expect(doc.body).toBe('R2-SECRET about')
    })
    it('helper stubs have the same shape as hook stubs (publicFields kept, no faked timestamps)', async () => {
      const doc = (await findPasswordGatedByID({ payload, collection: 'pages', id: ids.slugged })) as Json
      expect(doc.passwordProtected).toBe(true)
      expect(doc.slug).toBe('about')
      expect(doc.createdAt).not.toBe('')
      expect(JSON.stringify(doc)).not.toMatch(LEAK)
    })
    it('helpers still stub for a non-whitelisted user', async () => {
      const cust = (await payload.find({ collection: 'customers', overrideAccess: true })).docs[0]
      const doc = (await findPasswordGatedByID({ payload, collection: 'pages', id: ids.slugged, user: { ...cust, collection: 'customers' } })) as Json
      expect(doc.passwordProtected).toBe(true)
      expect(JSON.stringify(doc)).not.toMatch(LEAK)
    })
  })

  describe('M-2 password writes need a whitelisted user', () => {
    it('a non-whitelisted user with update access cannot clear or replace a password', async () => {
      for (const password of ['', 'customer-chosen']) {
        const r = await api('PATCH', `/api/pages/${ids.clearMe}`, {
          headers: auth(customerToken),
          body: { passwordProtection: { password } },
        })
        expect(r.status, r.text).toBe(403)
        expect(r.text).not.toMatch(LEAK)
      }
      const raw = (await payload.db.findOne({ collection: 'pages', where: { id: { equals: ids.clearMe } } })) as Json
      const pp = raw.passwordProtection as Json
      expect(pp.enabled).toBe(true)
      expect(pp.version).toBe(1)
    })
    it('a non-whitelisted user cannot create a document with a password', async () => {
      const r = await api('POST', '/api/pages', { headers: auth(customerToken), body: { title: 'x', passwordProtection: { password: 'abc' } } })
      expect(r.status, r.text).toBe(403)
    })
    it('a non-whitelisted user may still edit non-protection fields', async () => {
      const r = await api('PATCH', `/api/pages/${ids.clearMe}`, { headers: auth(customerToken), body: { views: 3 } })
      expect(r.status, r.text).toBe(200)
    })
    it('whitelisted editor and trusted server code (Local API, no user) may set and clear', async () => {
      const r = await api('PATCH', `/api/pages/${ids.clearMe}`, { headers: auth(editorToken), body: { passwordProtection: { password: 'editor-new' } } })
      expect(r.status, r.text).toBe(200)
      await payload.update({ collection: 'pages', id: ids.clearMe, data: { passwordProtection: { password: '' } } as never })
      const raw = (await payload.db.findOne({ collection: 'pages', where: { id: { equals: ids.clearMe } } })) as Json
      expect((raw.passwordProtection as Json).enabled).toBeFalsy()
    })
  })

  describe('M-3 disallowed public predicates are rejected, publicFields allowed', () => {
    it('where on a non-public field answers 400 without echoing the value', async () => {
      const r = await api('GET', '/api/pages?where[title][equals]=Locked')
      expect(r.status, r.text).toBe(400)
      expect(r.text).not.toContain('Locked')
      expect(r.text).toMatch(/title/)
    })
    it('count and sort on non-public fields answer 400', async () => {
      expect((await api('GET', '/api/pages/count?where[body][like]=x')).status).toBe(400)
      expect((await api('GET', '/api/pages?sort=title')).status).toBe(400)
    })
    it('GraphQL where on a non-public field errors', async () => {
      const r = await gql('{ Pages(where: { title: { equals: "Locked" } }) { totalDocs } }')
      expect(r.errors?.length ?? 0).toBeGreaterThan(0)
    })
    it('publicFields are filterable/sortable and visible on stubs', async () => {
      const r = await api('GET', '/api/pages?where[slug][equals]=about')
      expect(r.status, r.text).toBe(200)
      const docs = r.json.docs as Json[]
      expect(docs.map((d) => String(d.id))).toEqual([String(ids.slugged)])
      expect(docs[0]?.slug).toBe('about')
      expect(docs[0]?.passwordProtected).toBe(true)
      expect(r.text).not.toMatch(LEAK)
      expect((await api('GET', '/api/pages?sort=-slug')).status).toBe(200)
    })
    it('relationship paths: non-public target fields 400, public target fields allowed', async () => {
      expect((await api('GET', '/api/posts?where[page.body][like]=x')).status).toBe(400)
      const ok = await api('GET', '/api/posts?where[page.slug][equals]=locked-slug')
      expect(ok.status, ok.text).toBe(200)
      expect((ok.json.docs as Json[]).length).toBe(1)
    })
    it('privileged and whitelisted users keep full querying', async () => {
      for (const t of [adminToken, editorToken]) {
        const r = await api('GET', '/api/pages?where[title][equals]=Locked&sort=title', { headers: auth(t) })
        expect(r.status, r.text).toBe(200)
        expect((r.json.docs as Json[]).length).toBe(1)
      }
    })
  })

  describe('L-6 populated stubs are not shared-cacheable', () => {
    it('a non-protected collection response that populates a protected doc is private/no-store with Vary Cookie', async () => {
      const r = await api('GET', `/api/posts/${ids.post}?depth=1`)
      expect(r.status).toBe(200)
      expect(r.headers.get('cache-control') ?? '').toMatch(/no-store/)
      expect(r.headers.get('cache-control') ?? '').toMatch(/private/)
      expect(r.headers.get('vary') ?? '').toMatch(/cookie/i)
    })
  })

  describe('L-7 stub shape', () => {
    it('stubs do not fake non-string fields as empty strings', async () => {
      const r = await api('GET', `/api/pages/${ids.locked}`)
      expect(r.json.passwordProtected).toBe(true)
      for (const k of ['createdAt', 'updatedAt', '_status', 'publishedAt', 'views']) {
        expect(r.json[k], k).not.toBe('')
      }
      expect(r.text).not.toMatch(LEAK)
    })
    it('GraphQL list with timestamps, status and dates on locked docs has no errors', async () => {
      const r = await gql('{ Pages(limit: 50) { docs { id title slug createdAt updatedAt _status publishedAt views passwordProtected } } }')
      expect(r.errors, JSON.stringify(r.errors)).toBeUndefined()
      expect(JSON.stringify(r.data)).not.toMatch(LEAK)
    })
  })

  describe('L-5 memory limiter growth', () => {
    it('unlock attempts on many distinct missing ids do not grow the limiter without bound', async () => {
      for (let i = 0; i < 60; i++) {
        await api('POST', `/api/pages/${900000 + i}/unlock`, { headers: { origin: ORIGIN }, body: { password: 'x' } })
      }
      const size = (limiter as unknown as { size: () => number }).size()
      // 60 distinct missing ids; only real documents (plus one shared bucket per
      // collection for missing ids) may own limiter keys.
      expect(size).toBeLessThanOrEqual(20)
    }, 180_000)
  })
})
