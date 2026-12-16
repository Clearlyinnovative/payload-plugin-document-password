/**
 * Unlock rate limit must ignore spoofed X-Forwarded-For / X-Real-IP.
 * Key is document-scoped: `${collection}:${id}`.
 */
import { describe, expect, it } from 'vitest'
import { applyPasswordWrite } from '../../src/fields/passwordProtectionFields.js'
import {
  createPayloadUnlockEndpoints,
  type PayloadEndpointRequest,
} from '../../src/endpoints/payloadHandlers.js'
import { createRateLimiter } from '../../src/endpoints/unlock.js'
import { buildUnlockHandler } from '../../src/index.js'

const SECRET = 'xff-rate-limit-secret'
const COLLECTION = 'pages'
const DOC_ID = 'page-xff'
const PASSWORD = 'xff-doc-password'

describe('XFF cannot bypass unlock rate limit', () => {
  it('six different X-Forwarded-For values share one document-scoped bucket', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const rateLimiter = createRateLimiter({ windowMs: 60_000, maxAttempts: 5 })
    const endpoints = createPayloadUnlockEndpoints({
      collection: COLLECTION,
      cookiePrefix: 'payload-pp',
      tokenExpiration: 3600,
      rateLimiter,
      // Empty trustedOrigins now fails closed (MEDIUM-8), so name an origin.
      trustedOrigins: ['http://x.test'],
    })
    const unlock = endpoints.find((e) => e.path.includes('unlock'))
    expect(unlock).toBeDefined()
    if (unlock === undefined) return

    const xfFs = [
      '1.1.1.1',
      '2.2.2.2',
      '3.3.3.3',
      '4.4.4.4',
      '5.5.5.5',
      '6.6.6.6',
    ]

    /** @type {number[]} */
    const statuses: number[] = []
    for (const xff of xfFs) {
      const req: PayloadEndpointRequest = {
        routeParams: { id: DOC_ID },
        body: { password: 'wrong' },
        headers: {
          get: (name: string) => {
            const n = name.toLowerCase()
            if (n === 'x-forwarded-for') return xff
            if (n === 'x-real-ip') return `10.${xff}`
            if (n === 'origin') return 'http://x.test'
            return null
          },
        },
        payload: {
          secret: SECRET,
          findByID: async () => ({
            id: DOC_ID,
            passwordProtection: {
              enabled: true,
              hash: written.hash,
              version: written.version,
            },
          }),
        },
      }
      const res = await unlock.handler(req)
      statuses.push(res.status)
    }

    // 5 wrong attempts allowed, 6th is rate-limited regardless of XFF.
    expect(statuses.slice(0, 5).every((s) => s === 401)).toBe(true)
    expect(statuses[5]).toBe(429)
  })

  it('buildUnlockHandler also uses collection:id (not XFF)', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const rateLimiter = createRateLimiter({ windowMs: 60_000, maxAttempts: 2 })
    const handler = buildUnlockHandler({
      collection: COLLECTION,
      secret: SECRET,
      rateLimiter,
      getDoc: async () => ({
        passwordProtection: {
          enabled: true,
          hash: written.hash,
          version: written.version,
        },
      }),
    })

    const mk = (xff: string) =>
      handler({
        id: DOC_ID,
        body: { password: 'nope' },
        headers: {
          get: (name: string) =>
            name.toLowerCase() === 'x-forwarded-for' ? xff : null,
        },
      })

    expect((await mk('9.9.9.9')).ok).toBe(false)
    expect((await mk('8.8.8.8')).ok).toBe(false)
    const third = await mk('7.7.7.7')
    expect(third.ok).toBe(false)
    if (!third.ok) {
      expect(third.status).toBe(429)
    }
  })
})
