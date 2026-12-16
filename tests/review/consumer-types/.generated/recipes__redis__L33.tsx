import {
  documentPasswordPlugin,
  createRedisRateLimiter,
} from '@clearlyinnovative/payload-plugin-document-password'
import Redis from 'ioredis'

documentPasswordPlugin({
  collections: ['pages'],
  trustedOrigins: ['https://your.app'],
  rateLimiter: createRedisRateLimiter({
    redis: new Redis(process.env.REDIS_URL!),
    windowMs: 60_000,
    maxAttempts: 5,
    // optional: keyPrefix: 'payload-pp:rl:', commandTimeoutMs: 1000,
  }),
})
// recipes/redis.md:33
