import { describe, expect, it } from 'vitest'
import {
  createPayloadUnlockEndpoints,
  DOCUMENT_PASSWORD_INTERNAL_CONTEXT,
} from '../../src/endpoints/payloadHandlers.js'
import { parseUnlockToken, remainingTtlSeconds } from '../../src/crypto/token.js'
import { createShareLink, verifyShareToken } from '../../src/share/shareLink.js'

const SECRET = 'share-link-secret'

describe('shareLink', () => {
  it('creates a redeem URL whose token verifies', () => {
    const url = createShareLink({
      collection: 'pages',
      id: '1',
      version: 2,
      secret: SECRET,
      ttlSeconds: 600,
      redeemUrl: 'https://app.example/api/pages/1/share/redeem',
    })
    expect(url.startsWith('https://app.example/api/pages/1/share/redeem?token=')).toBe(
      true,
    )
    const token = new URL(url).searchParams.get('token') ?? ''
    expect(
      verifyShareToken(token, SECRET, {
        collection: 'pages',
        id: '1',
        version: 2,
      }),
    ).toBe(true)
  })

  it('share redeem Set-Cookie Max-Age uses remaining token TTL (not always 7200)', async () => {
    const NOW = 1_700_000_000
    const ttlSeconds = 600
    const tokenExpiration = 7200
    const url = createShareLink({
      collection: 'pages',
      id: '1',
      version: 2,
      secret: SECRET,
      ttlSeconds,
      redeemUrl: 'https://app.example/api/pages/1/share/redeem',
      nowSeconds: NOW,
    })
    const token = new URL(url).searchParams.get('token') ?? ''
    const claims = parseUnlockToken(token)?.claims
    expect(claims).toBeDefined()
    const expectedMaxAge = remainingTtlSeconds(
      claims!.exp,
      tokenExpiration,
      NOW + 100,
    )
    expect(expectedMaxAge).toBe(500)

    const endpoints = createPayloadUnlockEndpoints({
      collection: 'pages',
      cookiePrefix: 'payload-pp',
      tokenExpiration,
      enableShareLinks: true,
    })
    const redeem = endpoints.find((e) => e.path.includes('share/redeem'))
    expect(redeem).toBeDefined()
    if (redeem === undefined) return

    // Freeze Date.now for Max-Age calculation inside handler.
    const realNow = Date.now
    Date.now = () => (NOW + 100) * 1000
    try {
      const res = await redeem.handler({
        routeParams: { id: '1' },
        query: { token },
        payload: {
          secret: SECRET,
          findByID: async (args) => {
            expect(args.context?.[DOCUMENT_PASSWORD_INTERNAL_CONTEXT]).toBe(true)
            return {
              id: '1',
              passwordProtection: { enabled: true, hash: null, version: 2 },
            }
          },
        },
      })
      expect(res.status).toBe(200)
      const setCookie = res.headers.get('set-cookie') ?? ''
      expect(setCookie).toContain(`Max-Age=${String(expectedMaxAge)}`)
      expect(setCookie).not.toContain('Max-Age=7200')
    } finally {
      Date.now = realNow
    }
  })
})
