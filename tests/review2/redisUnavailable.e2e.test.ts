/**
 * Round-2: M-1 — a failing limiter backend answers 503 (documented), not 429.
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

const mkDoc = (payload: Payload) =>
  payload.create({
    collection: 'pages',
    data: { title: 'L', body: 'x', passwordProtection: { password: PW } } as never,
    overrideAccess: true,
  })

// One Payload boot per file (a second sqlite boot in one process skips the
// schema push); the Redis stub's failure mode is switched per test instead.
let mode: 'throw' | 'hang' = 'throw'
const failing = (): Promise<never> =>
  mode === 'throw' ? Promise.reject(new Error('ECONNREFUSED')) : new Promise<never>(() => {})

describe('M-1 limiter backend failure answers 503', () => {
  let ctx: Awaited<ReturnType<typeof boot>>
  let docId: string | number
  it('boots once with a failing Redis limiter', async () => {
    ctx = await boot('m1', {
      trustedOrigins: [ORIGIN],
      rateLimiter: createRedisRateLimiter({
        redis: { incr: failing, pexpire: failing, pttl: failing, del: failing },
        windowMs: 60_000,
        maxAttempts: 3,
        commandTimeoutMs: 200,
      }),
    })
    docId = (await mkDoc(ctx.payload)).id
  })
  it('throwing Redis client → 503 (not 429), fast', async () => {
    mode = 'throw'
    const r = await ctx.api('POST', `/api/pages/${docId}/unlock`, { headers: { origin: ORIGIN }, body: { password: PW } })
    expect(r.status).toBe(503)
    expect(r.json.ok).toBe(false)
  })
  it('hanging Redis client → 503 (does not hang the request)', async () => {
    // A freshly booted Payload test process occasionally stalls its event loop
    // for 2–6 s while idle (measured with no plugin request in flight), so the
    // wall-clock bound here only proves "answers instead of hanging"; the
    // timeout budget itself is asserted precisely on the limiter below.
    mode = 'hang'
    const t0 = Date.now()
    const r = await ctx.api('POST', `/api/pages/${docId}/unlock`, { headers: { origin: ORIGIN }, body: { password: PW } })
    expect(Date.now() - t0).toBeLessThan(15_000)
    expect(r.status).toBe(503)
  }, 30_000)
  it('createRedisRateLimiter.check on a hanging backend rejects within its commandTimeoutMs budget', async () => {
    const never = () => new Promise<never>(() => {})
    const lim = createRedisRateLimiter({ redis: { incr: never, pexpire: never, pttl: never, del: never }, windowMs: 1000, maxAttempts: 1, commandTimeoutMs: 200 })
    const t0 = performance.now()
    await expect(Promise.resolve(lim.check('k'))).rejects.toThrow(/timed out/)
    const ms = performance.now() - t0
    expect(ms).toBeGreaterThanOrEqual(190)
    expect(ms).toBeLessThan(1000)
  })
  it('createRedisRateLimiter.check rejects (instead of reporting "blocked") when the backend fails', async () => {
    const boom = async () => {
      throw new Error('down')
    }
    const lim = createRedisRateLimiter({ redis: { incr: boom, pexpire: boom, pttl: boom, del: boom }, windowMs: 1000, maxAttempts: 1 })
    await expect(Promise.resolve(lim.check('k'))).rejects.toThrow()
  })
})
