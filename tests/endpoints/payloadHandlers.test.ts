/**
 * Live Payload-shaped unlock/lock handlers: Set-Cookie flags, no body leaks.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { applyPasswordWrite } from '../../src/fields/passwordProtectionFields.js'
import {
  createPayloadUnlockEndpoints,
  DOCUMENT_PASSWORD_INTERNAL_CONTEXT,
  type PayloadEndpointRequest,
} from '../../src/endpoints/payloadHandlers.js'
import { createAfterReadGateHook } from '../../src/index.js'
import { verifyUnlockToken } from '../../src/crypto/token.js'
import { setNodeEnv } from '../helpers/setNodeEnv.js'

const SECRET = 'payload-handler-secret'
const COLLECTION = 'pages'
const DOC_ID = 'page-1'
const PASSWORD = 'handler-unlock-password'

const originalNodeEnv = process.env['NODE_ENV']

afterEach(() => {
  setNodeEnv(originalNodeEnv)
})

/**
 * @param stored - Password protection group on the mock doc.
 */
function mockReq(args: {
  password: string
  stored: { enabled: boolean; hash: string | null; version: number }
  origin?: string
  trustedOrigins?: string[]
}): {
  req: PayloadEndpointRequest
  endpoints: ReturnType<typeof createPayloadUnlockEndpoints>
} {
  const endpoints = createPayloadUnlockEndpoints({
    collection: COLLECTION,
    cookiePrefix: 'payload-pp',
    tokenExpiration: 3600,
    trustedOrigins: args.trustedOrigins ?? [],
    rateLimitMaxAttempts: 20,
  })

  const req: PayloadEndpointRequest = {
    routeParams: { id: DOC_ID },
    body: { password: args.password },
    headers: {
      get: (name: string) => {
        if (name.toLowerCase() === 'origin') {
          return args.origin ?? null
        }
        return null
      },
    },
    payload: {
      secret: SECRET,
      findByID: async (findArgs) => {
        expect(findArgs.collection).toBe(COLLECTION)
        expect(findArgs.id).toBe(DOC_ID)
        expect(findArgs.overrideAccess).toBe(true)
        expect(findArgs.showHiddenFields).toBe(true)
        expect(findArgs.context?.[DOCUMENT_PASSWORD_INTERNAL_CONTEXT]).toBe(true)
        return {
          id: DOC_ID,
          title: 'Secret',
          passwordProtection: { ...args.stored },
        }
      },
    },
  }

  return { req, endpoints }
}

describe('createPayloadUnlockEndpoints', () => {
  it('success → Set-Cookie HttpOnly; body has no token/hash/password/doc', async () => {
    setNodeEnv('production')
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const { req, endpoints } = mockReq({
      password: PASSWORD,
      stored: {
        enabled: true,
        hash: written.hash,
        version: written.version,
      },
      trustedOrigins: ['https://app.example.com'],
      origin: 'https://app.example.com',
    })
    const unlock = endpoints.find((e) => e.path.includes('unlock'))
    expect(unlock).toBeDefined()
    if (unlock === undefined) return

    const res = await unlock.handler(req)
    expect(res.status).toBe(200)
    const setCookie = res.headers.get('set-cookie')
    expect(setCookie).toBeTruthy()
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie).toContain('Secure')
    expect(setCookie).toContain('SameSite=Lax')
    expect(setCookie).not.toContain(PASSWORD)
    expect(setCookie).not.toContain(String(written.hash))

    const body = (await res.json()) as Record<string, unknown>
    expect(body).toEqual({ ok: true })
    expect(body).not.toHaveProperty('token')
    expect(JSON.stringify(body)).not.toContain('Secret')
    expect(JSON.stringify(body)).not.toContain('scrypt-v1')

    const match = setCookie?.match(/^[^=]+=([^;]+)/)
    const token = match?.[1] ? decodeURIComponent(match[1]) : ''
    expect(
      verifyUnlockToken(token, SECRET, {
        collection: COLLECTION,
        id: DOC_ID,
        version: written.version,
      }),
    ).toBe(true)
  })

  it('wrong password → 401 generic; no Set-Cookie', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const { req, endpoints } = mockReq({
      password: 'wrong',
      stored: {
        enabled: true,
        hash: written.hash,
        version: written.version,
      },
      trustedOrigins: ['https://app.example.com'],
      origin: 'https://app.example.com',
    })
    const unlock = endpoints.find((e) => e.path.includes('unlock'))
    if (unlock === undefined) return
    const res = await unlock.handler(req)
    expect(res.status).toBe(401)
    expect(res.headers.get('set-cookie')).toBeNull()
    const body = (await res.json()) as { error?: string }
    expect(body.error?.toLowerCase()).toContain('invalid')
  })

  it.each(['production', 'development', 'test'])('%s without trustedOrigins → 403 (CSRF fail closed in every env)', async (env) => {
    setNodeEnv(env)
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const { req, endpoints } = mockReq({
      password: PASSWORD,
      stored: {
        enabled: true,
        hash: written.hash,
        version: written.version,
      },
      trustedOrigins: [],
    })
    const unlock = endpoints.find((e) => e.path.includes('unlock'))
    if (unlock === undefined) return
    const res = await unlock.handler(req)
    expect(res.status).toBe(403)
  })

  it('untrusted origin → 403', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const { req, endpoints } = mockReq({
      password: PASSWORD,
      stored: {
        enabled: true,
        hash: written.hash,
        version: written.version,
      },
      trustedOrigins: ['https://trusted.example'],
      origin: 'https://evil.example',
    })
    const unlock = endpoints.find((e) => e.path.includes('unlock'))
    if (unlock === undefined) return
    const res = await unlock.handler(req)
    expect(res.status).toBe(403)
  })

  it('lock → clearing Set-Cookie Max-Age=0', async () => {
    const endpoints = createPayloadUnlockEndpoints({
      collection: COLLECTION,
      cookiePrefix: 'payload-pp',
      tokenExpiration: 3600,
      trustedOrigins: ['https://app.example.com'],
    })
    const lock = endpoints.find((e) => e.path.endsWith('/lock'))
    expect(lock).toBeDefined()
    if (lock === undefined) return
    const res = await lock.handler({
      routeParams: { id: DOC_ID },
      headers: { get: (n: string) => (n.toLowerCase() === 'origin' ? 'https://app.example.com' : null) },
    })
    expect(res.status).toBe(200)
    const setCookie = res.headers.get('set-cookie')
    expect(setCookie).toContain('Max-Age=0')
    expect(setCookie).toContain('HttpOnly')
  })

  it('lock rejects untrusted Origin like unlock', async () => {
    const endpoints = createPayloadUnlockEndpoints({
      collection: COLLECTION,
      cookiePrefix: 'payload-pp',
      tokenExpiration: 3600,
      trustedOrigins: ['https://trusted.example'],
    })
    const lock = endpoints.find((e) => e.path.endsWith('/lock'))
    expect(lock).toBeDefined()
    if (lock === undefined) return
    const res = await lock.handler({
      routeParams: { id: DOC_ID },
      headers: {
        get: (name: string) =>
          name.toLowerCase() === 'origin' ? 'https://evil.example' : null,
      },
    })
    expect(res.status).toBe(403)
  })

  it('afterRead skips gate for internal unlock context (hash available)', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: PASSWORD,
    })
    const hook = createAfterReadGateHook({
      collection: COLLECTION,
      cookiePrefix: 'payload-pp',
      configSecret: SECRET,
    })
    const doc = {
      id: DOC_ID,
      title: 'Secret',
      passwordProtection: {
        enabled: true,
        hash: written.hash,
        version: written.version,
      },
    }
    const internal = await hook({
      doc,
      req: {
        context: { [DOCUMENT_PASSWORD_INTERNAL_CONTEXT]: true },
        headers: { get: () => null },
        payload: { secret: SECRET },
      },
    })
    expect(internal['title']).toBe('Secret')
    expect(
      (internal['passwordProtection'] as { hash?: string }).hash,
    ).toBe(written.hash)

    const publicRead = await hook({
      doc,
      req: {
        headers: { get: () => null },
        payload: { secret: SECRET },
      },
    })
    expect(publicRead).toEqual({ id: DOC_ID, passwordProtected: true, title: '' })
  })
})
