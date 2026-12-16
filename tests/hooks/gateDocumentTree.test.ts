/**
 * Nested/relationship gating (depth > 0) security coverage.
 */
import { describe, expect, it } from 'vitest'
import { applyPasswordWrite } from '../../src/fields/passwordProtectionFields.js'
import { createUnlockToken, getUnlockCookieName } from '../../src/crypto/token.js'
import { gateDocumentTree } from '../../src/hooks/afterReadGate.js'

const SECRET = 'tree-gate-secret'
const COLLECTION = 'pages'

describe('gateDocumentTree', () => {
  it('stubs locked nested docs; leaves public parent fields', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: 'nested-secret',
    })
    const parent = {
      id: 'parent',
      title: 'Public parent',
      passwordProtection: { enabled: false, hash: null, version: 0 },
      related: {
        id: 'child',
        title: 'Secret child',
        passwordProtection: {
          enabled: true,
          hash: written.hash,
          version: written.version,
        },
      },
      items: [
        {
          id: 'child-2',
          title: 'Also secret',
          passwordProtection: {
            enabled: true,
            hash: written.hash,
            version: written.version,
          },
        },
      ],
    }
    const gated = gateDocumentTree({
      doc: parent,
      collection: COLLECTION,
      secret: SECRET,
      resolveNestedCollection: () => COLLECTION,
    })
    expect(gated['title']).toBe('Public parent')
    expect(gated['related']).toEqual({ id: 'child', passwordProtected: true, title: '' })
    expect(gated['items']).toEqual([{ id: 'child-2', passwordProtected: true, title: '' }])
    expect(JSON.stringify(gated)).not.toContain('scrypt-v1')
  })

  it('unlocks nested doc when scoped cookie matches', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: 'nested-secret',
    })
    const token = createUnlockToken(
      { collection: COLLECTION, id: 'child', version: written.version },
      SECRET,
      3600,
    )
    const cookieName = getUnlockCookieName('payload-pp', COLLECTION, 'child')
    const parent = {
      id: 'parent',
      title: 'Public parent',
      passwordProtection: { enabled: false, hash: null, version: 0 },
      related: {
        id: 'child',
        title: 'Secret child',
        passwordProtection: {
          enabled: true,
          hash: written.hash,
          version: written.version,
        },
      },
    }
    const gated = gateDocumentTree({
      doc: parent,
      collection: COLLECTION,
      secret: SECRET,
      cookieHeader: `${cookieName}=${token}`,
      resolveNestedCollection: () => COLLECTION,
    })
    expect(gated['related']).toMatchObject({
      id: 'child',
      title: 'Secret child',
    })
    expect(
      ((gated['related'] as Record<string, unknown>)['passwordProtection'] as
        | Record<string, unknown>
        | undefined)?.['hash'],
    ).toBeUndefined()
  })

  it('does not infinite-loop on self-shaped passwordProtection roots', async () => {
    const written = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: 'x',
    })
    const token = createUnlockToken(
      { collection: COLLECTION, id: 'root', version: written.version },
      SECRET,
      3600,
    )
    const name = getUnlockCookieName('payload-pp', COLLECTION, 'root')
    const doc = {
      id: 'root',
      title: 'Unlocked root',
      passwordProtection: {
        enabled: true,
        hash: written.hash,
        version: written.version,
      },
      nested: { plain: true },
    }
    const gated = gateDocumentTree({
      doc,
      collection: COLLECTION,
      secret: SECRET,
      cookieHeader: `${name}=${token}`,
    })
    expect(gated['title']).toBe('Unlocked root')
    expect(gated['nested']).toEqual({ plain: true })
  })
})
