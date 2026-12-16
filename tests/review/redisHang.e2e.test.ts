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

describe('MEDIUM-5 Redis limiter hang', () => {
  it('unlock fails fast with a rate-limit style status when Redis never answers', async () => {
    const never = () => new Promise<never>(() => {})
    const { payload, api } = await boot('m5', {
      trustedOrigins: [ORIGIN],
      rateLimiter: createRedisRateLimiter({
        redis: { incr: never, pexpire: never, pttl: never, del: never },
        windowMs: 60_000,
        maxAttempts: 5,
        commandTimeoutMs: 300,
      }),
    })
    const doc = await payload.create({
      collection: 'pages',
      data: { title: 'L', body: 'x', passwordProtection: { enabled: true, password: PW } } as never,
      overrideAccess: true,
    })
    const t0 = Date.now()
    const r = await api('POST', `/api/pages/${doc.id}/unlock`, { headers: { origin: ORIGIN }, body: { password: PW } })
    const elapsed = Date.now() - t0
    expect(elapsed).toBeLessThan(3000)
    expect([429, 503]).toContain(r.status)
    expect(r.json.ok).toBe(false)
  })
})
