/**
 * Anonymous where filters on content fields must not oracle locked plaintext.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildConfig, getPayload, type Payload } from 'payload'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { documentPasswordPlugin } from '../../src/index.js'
import { setNodeEnv } from '../helpers/setNodeEnv.js'

const SECRET = 'where-oracle-hmac-secret-at-least-32-ch!'
const ORIGIN = 'http://localhost:3000'
const PASSWORD = 'where-oracle-password'
const COLLECTION = 'pages'
const SECRET_BODY = 'WHERE_ORACLE_UNIQUE_PHRASE_ZZZ'

/**
 * @param args - Payload instance.
 */
function localReq(args: { payload: Payload; user?: unknown }): never {
  return {
    headers: new Headers(),
    context: {},
    payload: args.payload,
    user: args.user ?? null,
  } as never
}

describe('where oracle (anonymous)', () => {
  let payload: Payload
  let dbDir: string
  let lockedId: string | number
  let openId: string | number

  beforeAll(async () => {
    setNodeEnv('development')
    dbDir = mkdtempSync(join(tmpdir(), 'payload-pp-where-'))
    const config = await buildConfig({
      secret: SECRET,
      db: sqliteAdapter({
        client: { url: `file:${join(dbDir, 'where.db')}` },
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
    const locked = await payload.create({
      collection: COLLECTION,
      data: {
        title: 'Locked',
        body: SECRET_BODY,
        passwordProtection: { enabled: true, password: PASSWORD },
      },
      overrideAccess: true,
    })
    lockedId = locked.id
    const open = await payload.create({
      collection: COLLECTION,
      data: {
        title: 'Open',
        body: 'public copy',
        passwordProtection: { enabled: false },
      },
      overrideAccess: true,
    })
    openId = open.id
  }, 120_000)

  afterAll(async () => {
    if (payload !== undefined) await payload.destroy()
    if (dbDir !== undefined) rmSync(dbDir, { recursive: true, force: true })
  })

  it('anonymous where[body][like]=secret is rejected with a 400 that never echoes the value', async () => {
    const err = await payload
      .find({
        collection: COLLECTION,
        where: { body: { like: SECRET_BODY } },
        overrideAccess: true,
        req: localReq({ payload }),
      })
      .then(() => undefined, (e: Error & { status?: number }) => e)
    expect(err).toBeDefined()
    expect(err?.status).toBe(400)
    expect(err?.message).toContain('"body"')
    expect(JSON.stringify(err?.message)).not.toContain(SECRET_BODY)
  })

  it('anonymous where[id] still finds locked stub by id', async () => {
    const result = await payload.find({
      collection: COLLECTION,
      where: { id: { equals: lockedId } },
      overrideAccess: true,
      req: localReq({ payload }),
    })
    expect(result.docs.length).toBe(1)
    expect(result.docs[0]).toMatchObject({
      id: lockedId,
      passwordProtected: true,
    })
    expect(JSON.stringify(result.docs[0])).not.toContain(SECRET_BODY)
  })

  it('privileged user can still where-filter locked content', async () => {
    const result = await payload.find({
      collection: COLLECTION,
      where: { body: { like: SECRET_BODY } },
      overrideAccess: true,
      req: localReq({
        payload,
        user: { id: '1', collection: 'users', email: 'admin@example.com' },
      }),
    })
    const ids = result.docs.map((d) => String(d.id))
    expect(ids).toContain(String(lockedId))
    // open doc must not match secret body
    expect(ids).not.toContain(String(openId))
  })
})
