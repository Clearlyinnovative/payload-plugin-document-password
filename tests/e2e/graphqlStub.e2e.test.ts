/**
 * Anonymous GraphQL list with a locked doc must not 500 on required title.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildConfig, getPayload, type Payload } from 'payload'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import {
  documentPasswordPlugin,
  gateDocumentAfterRead,
} from '../../src/index.js'
import { setNodeEnv } from '../helpers/setNodeEnv.js'

const SECRET = 'graphql-stub-hmac-secret-at-least-32!!'
const ORIGIN = 'http://localhost:3000'
const PASSWORD = 'graphql-stub-password'
const COLLECTION = 'pages'
const SECRET_TITLE = 'GraphQL Stub Secret Title'
const SECRET_BODY = 'GraphQL Stub Secret Body'

describe('GraphQL stub redacts required string fields', () => {
  let payload: Payload
  let dbDir: string
  let docId: string | number

  beforeAll(async () => {
    setNodeEnv('development')
    dbDir = mkdtempSync(join(tmpdir(), 'payload-pp-gql-'))
    const config = await buildConfig({
      secret: SECRET,
      db: sqliteAdapter({
        client: { url: `file:${join(dbDir, 'gql.db')}` },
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
        title: SECRET_TITLE,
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

  it('lockedStub keeps id + passwordProtected and empty string title/body', () => {
    const stub = gateDocumentAfterRead({
      doc: {
        id: docId,
        title: SECRET_TITLE,
        body: SECRET_BODY,
        passwordProtection: {
          enabled: true,
          hash: 'scrypt-v1$x$y',
          version: 1,
        },
      },
      collection: COLLECTION,
      secret: SECRET,
      cookieHeader: null,
    })
    expect(stub['passwordProtected']).toBe(true)
    expect(stub['id']).toBe(docId)
    expect(stub['title']).toBe('')
    expect(stub['body']).toBe('')
    expect(JSON.stringify(stub)).not.toContain(SECRET_TITLE)
    expect(JSON.stringify(stub)).not.toContain(SECRET_BODY)
  })

  it('Local API find list returns redacted strings for locked docs', async () => {
    const result = await payload.find({
      collection: COLLECTION,
      overrideAccess: true,
      req: {
        headers: new Headers(),
        context: {},
        payload,
        user: null,
      } as never,
    })
    const hit = result.docs.find((d) => String(d.id) === String(docId))
    expect(hit).toBeDefined()
    expect(hit).toMatchObject({
      id: docId,
      passwordProtected: true,
      title: '',
    })
    expect(JSON.stringify(hit)).not.toContain(SECRET_TITLE)
    expect(JSON.stringify(hit)).not.toContain(SECRET_BODY)
  })
})
