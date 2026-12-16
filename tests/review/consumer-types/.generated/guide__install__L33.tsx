import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { buildConfig } from 'payload'
import { documentPasswordPlugin } from '@clearlyinnovative/payload-plugin-document-password'

export default buildConfig({
  secret: process.env.PAYLOAD_SECRET!,
  db: sqliteAdapter({ client: { url: process.env.DATABASE_URI! } }),
  collections: [
    {
      slug: 'pages',
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'body', type: 'textarea' },
      ],
    },
  ],
  plugins: [
    documentPasswordPlugin({
      collections: ['pages'],
      // Required in every environment — must match the exact browser
      // Origin (scheme + host + port), e.g. http://localhost:3000.
      // An empty list logs a warning at init and makes unlock and lock answer 403
      // (and throws when NODE_ENV=production).
      trustedOrigins: ['https://your.app'],
    }),
  ],
})
// guide/install.md:33
