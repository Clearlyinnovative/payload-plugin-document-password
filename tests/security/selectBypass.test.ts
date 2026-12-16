/**
 * Anonymous select omitting passwordProtection must not return locked body.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildConfig, getPayload, type Payload } from 'payload'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { documentPasswordPlugin } from '../../src/index.js'
import { setNodeEnv } from '../helpers/setNodeEnv.js'

const SECRET = 'select-bypass-hmac-secret-at-least-32!!'
const ORIGIN = 'http://localhost:3000'
const PASSWORD = 'select-bypass-password'
const COLLECTION = 'pages'
const SECRET_BODY = 'SELECT_BYPASS_SECRET_BODY_CONTENT'

/**
 * Minimal Local API request shape.
 *
 * @param args - Payload + optional user.
 */
function localReq(args: { payload: Payload; user?: unknown }): never {
  return {
    headers: new Headers(),
    context: {},
    payload: args.payload,
    user: args.user ?? null,
  } as never
}

describe('select bypass (anonymous)', () => {
  let payload: Payload
  let dbDir: string
  let docId: string | number

  beforeAll(async () => {
    setNodeEnv('development')
    dbDir = mkdtempSync(join(tmpdir(), 'payload-pp-select-'))
    const config = await buildConfig({
      secret: SECRET,
      db: sqliteAdapter({
        client: { url: `file:${join(dbDir, 'select.db')}` },
        push: true,
      }),
      collections: [
        { slug: 'users', auth: true, fields: [] },
        {
          slug: COLLECTION,
          access: {
            read: () => true,
            create: () => true,
            update: () => true,
          },
          fields: [
            { name: 'title', type: 'text', required: true },
            { name: 'body', type: 'textarea' },
          ],
        },
      ],
      plugins: [
        documentPasswordPlugin({
          collections: [COLLECTION],
          trustedOrigins: [ORIGIN],
        }),
      ],
    })
    payload = await getPayload({ config })
    const created = await payload.create({
      collection: COLLECTION,
      data: {
        title: 'Locked page',
        body: SECRET_BODY,
        passwordProtection: { enabled: true, password: PASSWORD },
      },
      overrideAccess: true,
    })
    docId = created.id
  }, 120_000)

  afterAll(async () => {
    if (payload !== undefined) await payload.destroy()
    if (dbDir !== undefined) rmSync(dbDir, { recursive: true, force: true })
  })

  it('findByID select[body] without passwordProtection → stub, no body leak', async () => {
    const doc = await payload.findByID({
      collection: COLLECTION,
      id: docId,
      // Omit passwordProtection — classic bypass vector.
      select: { body: true },
      overrideAccess: true,
      req: localReq({ payload }),
    })

    expect(JSON.stringify(doc)).not.toContain(SECRET_BODY)
    expect(doc).toMatchObject({ id: docId, passwordProtected: true })
    expect((doc as { body?: unknown }).body === SECRET_BODY).toBe(false)
    // Caller did not select passwordProtection — must not appear.
    expect(
      (doc as { passwordProtection?: unknown }).passwordProtection,
    ).toBeUndefined()
  })

  it('find list select[body] → locked docs stubbed, no body leak', async () => {
    const result = await payload.find({
      collection: COLLECTION,
      select: { body: true },
      overrideAccess: true,
      req: localReq({ payload }),
    })
    const hit = result.docs.find((d) => String(d.id) === String(docId))
    expect(hit).toBeDefined()
    expect(JSON.stringify(hit)).not.toContain(SECRET_BODY)
    expect(hit).toMatchObject({ id: docId, passwordProtected: true })
  })
})
