// Guide → Configuration "production-shaped config" (verbatim + buildConfig import)
import { buildConfig } from 'payload'
import {
  documentPasswordPlugin,
  createRedisRateLimiter,
} from '@clearlyinnovative/payload-plugin-document-password'
import Redis from 'ioredis'

const redis = new Redis(process.env.REDIS_URL!)

export default buildConfig({
  secret: 'x',
  db: {} as never,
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
