/**
 * Review regression suite (2026-12-15 second-pass review).
 *
 * Drives Payload's real REST pipeline (`handleEndpoints`) so query-string
 * parsing of `select`, `populate`, `where`, `sort` and plugin endpoints is the
 * same as a Next.js deployment. Each `it` maps to a finding id in
 * document-password-review.md.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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
import { createRequire } from 'node:module'
import {
  createShareLink,
  documentPasswordPlugin,
} from '../../src/index.js'
import { setNodeEnv } from '../helpers/setNodeEnv.js'

// @payloadcms/graphql is externalized and loads graphql's CJS build; vitest
// would hand this file the ESM build (dual-package hazard), so load CJS here.
const { graphql } = createRequire(import.meta.url)('graphql') as typeof import('graphql')

const SECRET = 'review-rest-hmac-secret-at-least-32-chars!!'
const ORIGIN = 'http://localhost:3100'
const BASE = 'http://localhost:3100'
const PW = 'review-rest-password-1'
const PW2 = 'review-rest-password-2'
const ADMIN = { email: 'admin@example.test', password: 'admin-test-pw-123' }
const CUSTOMER = { email: 'cust@example.test', password: 'cust-test-pw-123' }

type Json = Record<string, unknown>

describe('review findings — REST/GraphQL', () => {
  let payload: Payload
  let config: SanitizedConfig
  let dbDir: string
  let adminToken = ''
  let customerToken = ''
  const ids = {} as Record<string, string | number> & Record<"public" | "locked" | "lockedA" | "lockedZ" | "rlXff" | "rlVariant" | "rlRetry" | "variantCookie" | "post", string | number>

  /**
   * Sends a request through Payload's REST router.
   *
   * @param method - HTTP method.
   * @param path - Path beginning with `/api`.
   * @param init - Headers and optional JSON body.
   */
  async function api(
    method: string,
    path: string,
    init: { headers?: Record<string, string>; body?: unknown } = {},
  ): Promise<{ status: number; json: Json; headers: Headers; setCookie: string[] }> {
    const headers = new Headers(init.headers ?? {})
    if (init.body !== undefined && !headers.has('content-type')) {
      headers.set('content-type', 'application/json')
    }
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
    const setCookie =
      typeof (res.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie === 'function'
        ? (res.headers as Headers & { getSetCookie: () => string[] }).getSetCookie()
        : (res.headers.get('set-cookie') ?? '').split(/,(?=\s*[\w.-]+=)/).filter(Boolean)
    return { status: res.status, json, headers: res.headers, setCookie }
  }

  /** Unlock helper returning status, body and the unlock cookie pair. */
  async function unlock(
    id: string | number,
    password: string,
    headers: Record<string, string> = {},
  ) {
    const r = await api('POST', `/api/pages/${id}/unlock`, {
      headers: { origin: ORIGIN, ...headers },
      body: { password },
    })
    const pair = r.setCookie.map((c) => c.split(';')[0] ?? '').find((c) => c.startsWith('payload-pp.')) ?? ''
    return { ...r, pair }
  }

  /** Creates a locked page as admin via Local API. */
  async function createPage(data: Json): Promise<string | number> {
    const doc = await payload.create({ collection: 'pages', data: data as never, overrideAccess: true })
    return doc.id
  }

  beforeAll(async () => {
    setNodeEnv('development')
    dbDir = mkdtempSync(join(tmpdir(), 'payload-pp-review-'))
    config = await buildConfig({
      secret: SECRET,
      admin: { user: 'users' },
      db: sqliteAdapter({ client: { url: `file:${join(dbDir, 'review.db')}` }, push: true }),
      collections: [
        { slug: 'users', auth: true, fields: [] },
        {
          slug: 'customers',
          auth: true,
          access: { create: () => true, read: () => true },
          fields: [{ name: 'name', type: 'text' }],
        },
        {
          slug: 'pages',
          access: { read: () => true },
          fields: [
            { name: 'title', type: 'text', required: true },
            { name: 'body', type: 'textarea' },
            { name: 'embargoNotes', type: 'text' },
            { name: 'views', type: 'number' },
          ],
        },
        {
          slug: 'posts',
          access: { read: () => true },
          fields: [
            { name: 'title', type: 'text' },
            { name: 'page', type: 'relationship', relationTo: 'pages' },
            { name: 'pagesMany', type: 'relationship', relationTo: 'pages', hasMany: true },
          ],
        },
      ],
      plugins: [
        documentPasswordPlugin({
          collections: ['pages'],
          trustedOrigins: [ORIGIN],
          encryptFields: ['embargoNotes'],
          enableShareLinks: true,
        }),
      ],
    })
    payload = await getPayload({ config })

    await payload.create({ collection: 'users', data: ADMIN as never, overrideAccess: true })
    await payload.create({ collection: 'customers', data: CUSTOMER as never, overrideAccess: true })
    adminToken = (await payload.login({ collection: 'users', data: ADMIN })).token ?? ''
    customerToken = (await payload.login({ collection: 'customers', data: CUSTOMER })).token ?? ''

    ids.public = await createPage({ title: 'Public page', body: 'public body', views: 1 })
    ids.locked = await createPage({
      title: 'Secret title',
      body: 'SECRET-BODY-XYZ',
      embargoNotes: 'EMBARGO-NOTE',
      views: 42,
      passwordProtection: { enabled: true, password: PW },
    })
    ids.lockedA = await createPage({
      title: 'AAA-locked',
      body: 'alpha-secret',
      views: 7,
      passwordProtection: { enabled: true, password: PW2 },
    })
    ids.lockedZ = await createPage({
      title: 'ZZZ-locked',
      body: 'zulu-secret',
      views: 9,
      passwordProtection: { enabled: true, password: PW2 },
    })
    // Dedicated docs per rate-limit test (memory buckets are per doc).
    for (const k of ['rlXff', 'rlVariant', 'rlRetry', 'variantCookie']) {
      ids[k] = await createPage({
        title: k,
        body: `${k}-body`,
        passwordProtection: { enabled: true, password: PW },
      })
    }
    ids.post = (
      await payload.create({
        collection: 'posts',
        data: { title: 'post', page: ids.locked, pagesMany: [ids.locked, ids.lockedA, ids.public] } as never,
        overrideAccess: true,
      })
    ).id
  }, 180_000)

  afterAll(async () => {
    await payload?.destroy?.()
    rmSync(dbDir, { recursive: true, force: true })
  })

  const leaks = (v: unknown) => /SECRET-BODY|alpha-secret|zulu-secret|EMBARGO-NOTE|Secret title/.test(JSON.stringify(v))

  // ---------------------------------------------------------------- CRITICAL-1
  describe('CRITICAL-1 select/populate bypass', () => {
    it('byID select without passwordProtection returns a stub', async () => {
      const r = await api('GET', `/api/pages/${ids.locked}?select[body]=true&select[title]=true`)
      expect(leaks(r.json)).toBe(false)
      expect(r.json.passwordProtected).toBe(true)
    })
    it('list select without passwordProtection returns stubs for locked docs', async () => {
      const r = await api('GET', '/api/pages?select[body]=true&limit=50')
      expect(leaks(r.json)).toBe(false)
      const docs = r.json.docs as Json[]
      const pub = docs.find((d) => String(d.id) === String(ids.public))
      expect(pub?.body).toBe('public body')
      // caller did not select passwordProtection: it must not appear on public docs either
      expect(pub && 'passwordProtection' in pub).toBe(false)
    })
    it('populate on relationships cannot select locked fields', async () => {
      const r = await api('GET', `/api/posts/${ids.post}?depth=1&populate[pages][body]=true&populate[pages][title]=true`)
      expect(leaks(r.json)).toBe(false)
    })
    it('select=false exclusion does not leak', async () => {
      const r = await api('GET', `/api/pages/${ids.locked}?select[passwordProtection]=false`)
      expect(leaks(r.json)).toBe(false)
    })
  })

  // ---------------------------------------------------------------- CRITICAL-2
  describe('CRITICAL-2 encryptFields + select', () => {
    it('select of an encrypted field never returns plaintext anonymously', async () => {
      const r = await api('GET', `/api/pages/${ids.locked}?select[embargoNotes]=true`)
      expect(JSON.stringify(r.json)).not.toContain('EMBARGO-NOTE')
    })
    it('encrypted field is ciphertext at rest', async () => {
      const raw = (await payload.db.findOne({
        collection: 'pages',
        where: { id: { equals: ids.locked } },
      })) as Json
      expect(String(raw.embargoNotes)).toMatch(/^enc-v1\$/)
    })
    it('admin still reads decrypted plaintext', async () => {
      const r = await api('GET', `/api/pages/${ids.locked}`, { headers: { authorization: `JWT ${adminToken}` } })
      expect(r.json.embargoNotes).toBe('EMBARGO-NOTE')
    })
  })

  // ---------------------------------------------------------------- HIGH-1
  describe('HIGH-1 where/sort oracle', () => {
    const idsOf = (j: Json) => ((j.docs as Json[]) ?? []).map((d) => String(d.id)).sort()
    it('matching vs non-matching body predicate is indistinguishable', async () => {
      const hit = await api('GET', '/api/pages?where[body][like]=SECRET-BODY-X&limit=50')
      const miss = await api('GET', '/api/pages?where[body][like]=SECRET-BODY-Q&limit=50')
      expect(idsOf(hit.json)).toEqual(idsOf(miss.json))
    })
    it('cross-collection relationship predicates are indistinguishable (one hop from a public collection)', async () => {
      for (const path of ['page.body', 'pagesMany.body', 'page.views']) {
        const val = path.endsWith('views') ? ['42', '43'] : ['SECRET-BODY-X', 'SECRET-BODY-Q']
        const op = path.endsWith('views') ? 'equals' : 'like'
        const hit = await api('GET', `/api/posts?where[${path}][${op}]=${val[0]}&limit=50`)
        const miss = await api('GET', `/api/posts?where[${path}][${op}]=${val[1]}&limit=50`)
        expect(idsOf(hit.json), path).toEqual(idsOf(miss.json))
        const hitC = await api('GET', `/api/posts/count?where[${path}][${op}]=${val[0]}`)
        const missC = await api('GET', `/api/posts/count?where[${path}][${op}]=${val[1]}`)
        expect(hitC.json.totalDocs, `count ${path}`).toBe(missC.json.totalDocs)
      }
      const s1 = await api('GET', '/api/posts?sort=page.body&limit=50')
      expect(s1.status).toBeLessThan(500)
    })
    it('admin can still filter posts through the relationship', async () => {
      const hit = await api('GET', '/api/posts?where[page.body][like]=SECRET-BODY-X&limit=50', { headers: { authorization: `JWT ${adminToken}` } })
      expect(((hit.json.docs as Json[]) ?? []).length).toBe(1)
    })
    it('number predicate is indistinguishable', async () => {
      const hit = await api('GET', '/api/pages?where[views][equals]=42&limit=50')
      const miss = await api('GET', '/api/pages?where[views][equals]=43&limit=50')
      expect(idsOf(hit.json)).toEqual(idsOf(miss.json))
    })
    it('nested or/and predicates are indistinguishable', async () => {
      const hit = await api('GET', '/api/pages?where[or][0][and][0][title][like]=Secret&limit=50')
      const miss = await api('GET', '/api/pages?where[or][0][and][0][title][like]=Nomatch&limit=50')
      expect(idsOf(hit.json)).toEqual(idsOf(miss.json))
    })
    it('count endpoint is indistinguishable', async () => {
      const hit = await api('GET', '/api/pages/count?where[body][like]=SECRET-BODY-X')
      const miss = await api('GET', '/api/pages/count?where[body][like]=SECRET-BODY-Q')
      expect(hit.json.totalDocs).toBe(miss.json.totalDocs)
    })
    it('sort on a content field does not order locked docs', async () => {
      const q = 'select[id]=true&limit=50&where[passwordProtection.enabled][equals]=true'
      const asc = await api('GET', `/api/pages?sort=body&${q}`)
      const desc = await api('GET', `/api/pages?sort=-body&${q}`)
      const order = (j: Json) => ((j.docs as Json[]) ?? []).map((d) => String(d.id))
      expect(order(asc.json)).toEqual(order(desc.json))
    })
    it('admin where filters still work', async () => {
      const r = await api('GET', '/api/pages?where[body][like]=SECRET-BODY-X', {
        headers: { authorization: `JWT ${adminToken}` },
      })
      expect(idsOf(r.json)).toEqual([String(ids.locked)])
    })
  })

  // ---------------------------------------------------------------- HIGH-2/3
  describe('HIGH-2/3 rate-limit bucket', () => {
    it('rotating X-Forwarded-For does not escape the limit', async () => {
      const codes: number[] = []
      for (let i = 0; i < 10; i++) {
        codes.push((await unlock(ids.rlXff, 'wrong', { 'x-forwarded-for': `10.0.0.${i}` })).status)
      }
      expect(codes).toContain(429)
    })
    it('id variants share the canonical bucket', async () => {
      for (let i = 0; i < 6; i++) await unlock(ids.rlVariant, 'wrong')
      for (const v of [`0${ids.rlVariant}`, `00${ids.rlVariant}`, `${ids.rlVariant}.0`]) {
        const r = await unlock(v, PW)
        expect(r.status, `variant ${v}`).not.toBe(200)
      }
    })
    it('unlock via a padded id issues a cookie for the canonical id', async () => {
      const r = await unlock(`0${ids.variantCookie}`, PW)
      if (r.status === 200) {
        expect(r.pair.startsWith(`payload-pp.pages.${ids.variantCookie}=`)).toBe(true)
      } else {
        expect([401, 404]).toContain(r.status)
      }
    })
  })

  // ---------------------------------------------------------------- MEDIUM-1
  it('MEDIUM-1 lock rejects untrusted / missing Origin', async () => {
    const evil = await api('POST', `/api/pages/${ids.locked}/lock`, { headers: { origin: 'http://evil.test' } })
    expect(evil.status).toBe(403)
    expect(evil.setCookie.join(';')).not.toContain('payload-pp.')
    const none = await api('POST', `/api/pages/${ids.locked}/lock`)
    expect(none.status).toBe(403)
    const ok = await api('POST', `/api/pages/${ids.locked}/lock`, { headers: { origin: ORIGIN } })
    expect(ok.status).toBe(200)
  })

  // ---------------------------------------------------------------- MEDIUM-2
  describe('MEDIUM-2 version/hash not client-writable', () => {
    it('PATCH cannot set version or hash', async () => {
      const id = await createPage({ title: 'm2', body: 'm2', passwordProtection: { enabled: true, password: PW } })
      const before = (await payload.db.findOne({ collection: 'pages', where: { id: { equals: id } } })) as Json
      const pp0 = before.passwordProtection as Json
      const auth = { authorization: `JWT ${adminToken}` }
      await api('PATCH', `/api/pages/${id}`, { headers: auth, body: { passwordProtection: { version: 0 } } })
      await api('PATCH', `/api/pages/${id}`, { headers: auth, body: { passwordProtection: { hash: 'plaintext-oops' } } })
      const after = (await payload.db.findOne({ collection: 'pages', where: { id: { equals: id } } })) as Json
      const pp1 = after.passwordProtection as Json
      expect(pp1.version).toBe(pp0.version)
      expect(pp1.hash).toBe(pp0.hash)
      expect(String(pp1.hash)).toMatch(/^scrypt-v1\$/)
    })
    it('password change always yields a version greater than any previous one', async () => {
      const id = await createPage({ title: 'm2b', body: 'm2b', passwordProtection: { enabled: true, password: PW } })
      const auth = { authorization: `JWT ${adminToken}` }
      await api('PATCH', `/api/pages/${id}`, { headers: auth, body: { passwordProtection: { password: PW2 } } })
      const old = await unlock(id, PW2)
      expect(old.status).toBe(200)
      await api('PATCH', `/api/pages/${id}`, { headers: auth, body: { passwordProtection: { version: 1 } } })
      await api('PATCH', `/api/pages/${id}`, { headers: auth, body: { passwordProtection: { password: PW } } })
      // cookie minted for the PW2 era must not come back
      const r = await api('GET', `/api/pages/${id}`, { headers: { cookie: old.pair } })
      expect(r.json.passwordProtected).toBe(true)
    })
  })

  // ---------------------------------------------------------------- MEDIUM-3
  it('MEDIUM-3 enabling protection without a password is rejected', async () => {
    const r = await api('POST', '/api/pages', {
      headers: { authorization: `JWT ${adminToken}` },
      body: { title: 'nopw', body: 'nopw', passwordProtection: { enabled: true } },
    })
    expect(r.status).toBeGreaterThanOrEqual(400)
    const id = await createPage({ title: 'm3', body: 'm3' })
    const u = await api('PATCH', `/api/pages/${id}`, {
      headers: { authorization: `JWT ${adminToken}` },
      body: { passwordProtection: { enabled: true } },
    })
    expect(u.status).toBeGreaterThanOrEqual(400)
    const raw = (await payload.db.findOne({ collection: 'pages', where: { id: { equals: id } } })) as Json
    expect((raw.passwordProtection as Json).enabled).toBeFalsy()
  })

  // ---------------------------------------------------------------- MEDIUM-4
  describe('MEDIUM-4 GraphQL', () => {
    async function gql(query: string, headers: Record<string, string> = {}) {
      const { schema } = configToSchema(config)
      const req = await createPayloadRequest({
        config,
        request: new Request(`${BASE}/api/graphql`, { method: 'POST', headers }),
      })
      return graphql({ schema, source: query, contextValue: { req, headers: {} } })
    }
    it('list containing a locked doc with required fields does not error', async () => {
      const r = await gql('{ Pages(limit: 50) { docs { id title body passwordProtected } } }')
      expect(r.errors ?? []).toEqual([])
      const docs = ((r.data as Json).Pages as Json).docs as Json[]
      const locked = docs.find((d) => String(d.id) === String(ids.locked))
      expect(locked?.passwordProtected).toBe(true)
      expect(leaks(docs)).toBe(false)
      const pub = docs.find((d) => String(d.id) === String(ids.public))
      expect(pub?.passwordProtected).toBe(false)
      expect(pub?.body).toBe('public body')
    })
    it('GraphQL where cannot oracle', async () => {
      const hit = await gql('{ Pages(where: { body: { like: "SECRET-BODY-X" } }) { totalDocs } }')
      const miss = await gql('{ Pages(where: { body: { like: "SECRET-BODY-Q" } }) { totalDocs } }')
      // Either both answer data with equal totals, or both are rejected the same
      // way (round 2, M-3: non-public filters error) — never a difference that
      // depends on the hidden value.
      const norm = (r: unknown) => JSON.stringify(r).replace(/SECRET-BODY-[XQ]/g, '')
      expect(norm(hit)).toBe(norm(miss))
    })
  })

  // ---------------------------------------------------------------- LOW
  it('LOW-2 429 carries Retry-After', async () => {
    let last = await unlock(ids.rlRetry, 'wrong')
    for (let i = 0; i < 6; i++) last = await unlock(ids.rlRetry, 'wrong')
    expect(last.status).toBe(429)
    expect(Number(last.headers.get('retry-after'))).toBeGreaterThan(0)
  })

  it('LOW-3 gated REST reads are not publicly cacheable', async () => {
    for (const path of [`/api/pages/${ids.locked}`, '/api/pages']) {
      const r = await api('GET', path)
      expect(r.headers.get('cache-control') ?? '', path).toMatch(/private|no-store/)
      expect(r.headers.get('vary') ?? '', path).toMatch(/cookie/i)
    }
  })

  it('LOW-4 share tokens and unlock cookies are not interchangeable', async () => {
    const u = await unlock(ids.lockedA, PW2)
    expect(u.status).toBe(200)
    const unlockValue = u.pair.split('=').slice(1).join('=')
    const asShare = await api('GET', `/api/pages/${ids.lockedA}/share/redeem?token=${encodeURIComponent(unlockValue)}`)
    expect(asShare.status).toBe(401)
    const url = createShareLink({ collection: 'pages', id: String(ids.lockedA), version: 1, secret: payload.secret, ttlSeconds: 600, redeemUrl: '/r' })
    const share = new URL(url, BASE).searchParams.get('token') ?? ''
    const asCookie = await api('GET', `/api/pages/${ids.lockedA}`, { headers: { cookie: `payload-pp.pages.${ids.lockedA}=${share}` } })
    expect(asCookie.json.passwordProtected).toBe(true)
    // redeem still works and the cookie it sets reads the doc
    const redeem = await api('GET', `/api/pages/${ids.lockedA}/share/redeem?token=${encodeURIComponent(share)}`)
    expect(redeem.status).toBe(200)
    const pair = redeem.setCookie.map((c) => c.split(';')[0] ?? '').find((c) => c.startsWith('payload-pp.')) ?? ''
    const read = await api('GET', `/api/pages/${ids.lockedA}`, { headers: { cookie: pair } })
    expect(read.json.body).toBe('alpha-secret')
  })

  it('LOW-5 share redeem cookie Max-Age is the remaining token TTL', async () => {
    const url = createShareLink({ collection: 'pages', id: String(ids.lockedZ), version: 1, secret: payload.secret, ttlSeconds: 600, redeemUrl: '/r' })
    const token = new URL(url, BASE).searchParams.get('token') ?? ''
    const r = await api('GET', `/api/pages/${ids.lockedZ}/share/redeem?token=${encodeURIComponent(token)}`)
    const cookie = r.setCookie.find((c) => c.startsWith('payload-pp.')) ?? ''
    const maxAge = Number(/Max-Age=(\d+)/i.exec(cookie)?.[1])
    expect(maxAge).toBeGreaterThan(590)
    expect(maxAge).toBeLessThanOrEqual(600)
  })

  it('LOW-9 public vs missing doc unlock responses are identical', async () => {
    const pub = await unlock(ids.public, 'x')
    const missing = await unlock(999_999, 'x')
    expect(pub.status).toBe(missing.status)
    expect(pub.json).toEqual(missing.json)
  })

  it('HIGH-5 support: customers are not whitelisted (baseline)', async () => {
    const r = await api('GET', `/api/pages/${ids.locked}`, { headers: { authorization: `JWT ${customerToken}` } })
    expect(r.json.passwordProtected).toBe(true)
  })
})
