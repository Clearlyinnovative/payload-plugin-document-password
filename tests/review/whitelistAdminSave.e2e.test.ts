/**
 * Review regression suite — findings that need their own plugin configuration.
 * HIGH-6 (custom whitelist + admin save), MEDIUM-5 (Redis hang),
 * MEDIUM-8 (empty trustedOrigins outside production).
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { buildConfig, getPayload, handleEndpoints, type Payload, type SanitizedConfig } from 'payload'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import {
  createRedisRateLimiter,
  documentPasswordPlugin,
  type DocumentPasswordPluginOptions,
} from '../../src/index.js'
import { setNodeEnv } from '../helpers/setNodeEnv.js'

const SECRET = 'review-variants-hmac-secret-at-least-32!!'
const ORIGIN = 'http://localhost:3100'
const PW = 'variant-password-1'
const ADMIN = { email: 'admin@example.test', password: 'admin-test-pw-123' }

type Json = Record<string, unknown>
const cleanups: Array<() => Promise<void>> = []

afterAll(async () => {
  for (const c of cleanups) await c()
})

/**
 * Boots an isolated Payload instance with the given plugin options.
 *
 * @param key - Unique cache key for getPayload.
 * @param plugin - Plugin options except collections.
 */
async function boot(key: string, plugin: Omit<DocumentPasswordPluginOptions, 'collections'>) {
  setNodeEnv('development')
  const dir = mkdtempSync(join(tmpdir(), `payload-pp-${key}-`))
  const config: SanitizedConfig = await buildConfig({
    secret: SECRET,
    admin: { user: 'users' },
    db: sqliteAdapter({ client: { url: `file:${join(dir, 'v.db')}` }, push: true }),
    collections: [
      { slug: 'users', auth: true, fields: [{ name: 'roles', type: 'select', hasMany: true, options: ['editor', 'admin'] }] },
      {
        slug: 'pages',
        access: { read: () => true },
        fields: [
          { name: 'title', type: 'text', required: true },
          { name: 'body', type: 'textarea' },
        ],
      },
    ],
    plugins: [documentPasswordPlugin({ collections: ['pages'], ...plugin })],
  })
  const payload: Payload = await getPayload({ config, key } as never)
  cleanups.push(async () => {
    await payload.destroy?.()
    rmSync(dir, { recursive: true, force: true })
  })
  const api = async (method: string, path: string, init: { headers?: Record<string, string>; body?: unknown } = {}) => {
    const headers = new Headers(init.headers ?? {})
    if (init.body !== undefined) headers.set('content-type', 'application/json')
    const res = await handleEndpoints({
      config,
      payloadInstanceCacheKey: key,
      request: new Request(`${ORIGIN}${path}`, {
        method,
        headers,
        body: init.body === undefined ? null : JSON.stringify(init.body),
      }),
    } as never)
    const text = await res.text()
    let json: Json = {}
    try {
      json = JSON.parse(text) as Json
    } catch {
      json = { raw: text }
    }
    return { status: res.status, json }
  }
  return { payload, api }
}

describe('HIGH-6 custom whitelist (docs example) + admin-panel save', () => {
  it('non-whitelisted admin save keeps protection; whitelisted editor can clear explicitly', async () => {
    const { payload, api } = await boot('h6', {
      trustedOrigins: [ORIGIN],
      // verbatim shape of the Configuration page example
      whitelistUsers: ({ user }) =>
        Boolean(user && (user as { roles?: string[] }).roles?.includes('editor')),
    })
    await payload.create({ collection: 'users', data: ADMIN as never, overrideAccess: true })
    const EDITOR = { email: 'editor@example.test', password: 'editor-test-pw-123' }
    await payload.create({ collection: 'users', data: { ...EDITOR, roles: ['editor'] } as never, overrideAccess: true })
    const token = (await payload.login({ collection: 'users', data: ADMIN })).token ?? ''
    const editorToken = (await payload.login({ collection: 'users', data: EDITOR })).token ?? ''
    const doc = await payload.create({
      collection: 'pages',
      data: { title: 'Locked', body: 'H6-SECRET', passwordProtection: { enabled: true, password: PW } } as never,
      overrideAccess: true,
    })
    // What the admin form submits when the edit view was fed a stub: a new
    // title and the unchecked checkbox, but no password intent.
    await api('PATCH', `/api/pages/${doc.id}`, {
      headers: { authorization: `JWT ${token}` },
      body: { title: 'edited-title', passwordProtection: { enabled: false } },
    })
    let raw = (await payload.db.findOne({ collection: 'pages', where: { id: { equals: doc.id } } })) as Json
    const pp = raw.passwordProtection as Json
    expect(pp.enabled).toBe(true)
    expect(pp.version).toBe(1)
    expect(String(pp.hash)).toMatch(/^scrypt-v1\$/)
    const anon = await api('GET', `/api/pages/${doc.id}`)
    expect(anon.json.passwordProtected).toBe(true)
    expect(JSON.stringify(anon.json)).not.toContain('H6-SECRET')

    // A whitelisted editor can still turn protection off with an explicit clear.
    await api('PATCH', `/api/pages/${doc.id}`, {
      headers: { authorization: `JWT ${editorToken}` },
      body: { passwordProtection: { password: '' } },
    })
    raw = (await payload.db.findOne({ collection: 'pages', where: { id: { equals: doc.id } } })) as Json
    expect((raw.passwordProtection as Json).enabled).toBeFalsy()
  })
})
