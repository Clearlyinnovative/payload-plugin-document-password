import { describe, expect, it } from 'vitest'
import { createRedisRateLimiter } from '../../src/rateLimit/redis.js'
import type { RedisLike } from '../../src/rateLimit/types.js'

/**
 * Minimal in-memory Redis fake for unit tests.
 */
function createFakeRedis(): RedisLike & { store: Map<string, { n: number; exp: number }> } {
  const store = new Map<string, { n: number; exp: number }>()
  return {
    store,
    async incr(key: string) {
      const now = Date.now()
      const cur = store.get(key)
      if (cur === undefined || cur.exp < now) {
        store.set(key, { n: 1, exp: Number.POSITIVE_INFINITY })
        return 1
      }
      cur.n += 1
      return cur.n
    },
    async pexpire(key: string, ms: number) {
      const cur = store.get(key)
      if (cur !== undefined) {
        cur.exp = Date.now() + ms
      }
    },
    async pttl(key: string) {
      const cur = store.get(key)
      if (cur === undefined) return -2
      const left = cur.exp - Date.now()
      return left > 0 ? left : -1
    },
    async del(key: string) {
      store.delete(key)
    },
  }
}

describe('createRedisRateLimiter', () => {
  it('blocks after maxAttempts and resets', async () => {
    const redis = createFakeRedis()
    const limiter = createRedisRateLimiter({
      redis,
      windowMs: 60_000,
      maxAttempts: 2,
    })
    expect((await limiter.check('a')).allowed).toBe(true)
    expect((await limiter.check('a')).allowed).toBe(true)
    const blocked = await limiter.check('a')
    expect(blocked.allowed).toBe(false)
    await limiter.reset('a')
    expect((await limiter.check('a')).allowed).toBe(true)
  })

  it('rejects when Redis commands hang past commandTimeoutMs', async () => {
    const hanging: RedisLike = {
      incr: () => new Promise(() => {}),
      pexpire: async () => undefined,
      pttl: async () => -1,
      del: async () => undefined,
    }
    const limiter = createRedisRateLimiter({
      redis: hanging,
      windowMs: 60_000,
      maxAttempts: 5,
      commandTimeoutMs: 50,
    })
    const started = Date.now()
    await expect(Promise.resolve(limiter.check('hang'))).rejects.toThrow(/timed out/)
    const elapsed = Date.now() - started
    expect(elapsed).toBeLessThan(5_000)
  })
})
