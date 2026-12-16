import { describe, expect, it, vi } from 'vitest'
import { createUnlockToken, getUnlockCookieName } from '../../src/crypto/token.js'
import { DOCUMENT_PASSWORD_INTERNAL_CONTEXT } from '../../src/endpoints/payloadHandlers.js'
import { findPasswordGatedByID } from '../../src/helpers/findPasswordGated.js'

const SECRET = 'test-hmac-secret-key-do-not-use-in-prod'
const COOKIE_PREFIX = 'payload-pp'
const COLLECTION = 'pages'
const DOC_ID = '2'
const VERSION = 1

/**
 * Locked document as stored (before afterRead).
 *
 * @returns Full locked doc including hash.
 */
function fullLockedDoc(): Record<string, unknown> & { id: string } {
  return {
    id: DOC_ID,
    title: 'Embargoed',
    body: 'secret body',
    passwordProtection: {
      enabled: true,
      hash: 'scrypt-v1$salt$hash',
      version: VERSION,
    },
  }
}

describe('findPasswordGatedByID', () => {
  it('loads with internal context then unlocks via visitor cookies', async () => {
    const findByID = vi.fn(async (args: { context?: Record<string, unknown> }) => {
      expect(args.context?.[DOCUMENT_PASSWORD_INTERNAL_CONTEXT]).toBe(true)
      return fullLockedDoc()
    })
    const token = createUnlockToken(
      { collection: COLLECTION, id: DOC_ID, version: VERSION },
      SECRET,
      3600,
    )
    const name = getUnlockCookieName(COOKIE_PREFIX, COLLECTION, DOC_ID)
    const result = await findPasswordGatedByID({
      payload: { secret: SECRET, findByID, find: vi.fn() },
      collection: COLLECTION,
      id: DOC_ID,
      cookies: `${name}=${token}`,
      cookiePrefix: COOKIE_PREFIX,
    })
    expect(result['title']).toBe('Embargoed')
    expect(result['passwordProtected']).toBeUndefined()
    expect(findByID).toHaveBeenCalledOnce()
  })

  it('stubs when cookies are missing even though load bypasses afterRead', async () => {
    const result = await findPasswordGatedByID({
      payload: {
        secret: SECRET,
        findByID: async () => fullLockedDoc(),
        find: vi.fn(),
      },
      collection: COLLECTION,
      id: DOC_ID,
    })
    expect(result).toEqual({ id: DOC_ID, passwordProtected: true, title: '', body: '' })
  })
})
