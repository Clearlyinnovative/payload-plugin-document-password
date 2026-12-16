import {
  documentPasswordPlugin,
  createRedisRateLimiter,
} from '@clearlyinnovative/payload-plugin-document-password'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { buildConfig } from 'payload'
import Redis from 'ioredis'

const redis = new Redis(process.env.REDIS_URL!)

export default buildConfig({
  secret: process.env.PAYLOAD_SECRET!,
  db: sqliteAdapter({ client: { url: process.env.DATABASE_URI! } }),
  collections: [{ slug: 'pages', fields: [{ name: 'body', type: 'textarea' }] }, { slug: 'pressReleases', fields: [{ name: 'body', type: 'textarea' }] }],
  plugins: [
    documentPasswordPlugin({
      collections: ['pages', 'pressReleases'],
      trustedOrigins: ['https://www.example.com', 'https://example.com'],
      tokenExpiration: 60 * 60 * 4,
      encryptFields: ['body'],
      enableShareLinks: true,
      rateLimiter: createRedisRateLimiter({
        redis,
        windowMs: 60_000,
        maxAttempts: 5,
      }),
    }),
  ],
})
// guide/configuration.md:75
