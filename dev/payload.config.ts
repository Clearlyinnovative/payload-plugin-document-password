/**
 * Local Payload app used to develop and demo this plugin (official plugin `dev/` convention).
 */
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { documentPasswordPlugin } from '@clearlyinnovative/payload-plugin-document-password'

import { mintShareLinkEndpoint } from './endpoints/mintShareLink.js'
import { testEmailAdapter } from './helpers/testEmailAdapter.js'
import { seed } from './seed.js'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

if (!process.env['ROOT_DIR']) {
  process.env['ROOT_DIR'] = dirname
}

/**
 * Builds the Payload config for the plugin sandbox.
 *
 * @returns Payload config promise.
 */
export default buildConfig({
  admin: {
    user: 'users',
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [
    {
      slug: 'users',
      auth: true,
      fields: [],
    },
    {
      slug: 'pages',
      admin: {
        useAsTitle: 'title',
      },
      access: {
        read: () => true,
        create: () => true,
        update: () => true,
        delete: () => true,
      },
      endpoints: [mintShareLinkEndpoint],
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'body', type: 'textarea' },
      ],
    },
  ],
  db: sqliteAdapter({
    client: {
      url: process.env['DATABASE_URL'] ?? `file:${path.resolve(dirname, 'document-password.db')}`,
    },
  }),
  email: testEmailAdapter,
  onInit: async (payload) => {
    await seed(payload)
  },
  plugins: [
    documentPasswordPlugin({
      collections: ['pages'],
      trustedOrigins: [
        process.env['NEXT_PUBLIC_SERVER_URL'] ?? 'http://localhost:3000',
      ],
      enableShareLinks: true,
      // Mint-side convention used by `dev/endpoints/mintShareLink.ts`.
      shareLinkExpiration: 60 * 30,
    }),
  ],
  secret: process.env['PAYLOAD_SECRET'] ?? 'dev-document-password-secret-change-me',
  sharp,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
})
