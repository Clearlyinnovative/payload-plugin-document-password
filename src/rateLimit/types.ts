/**
 * Durable rate-limiter contract for unlock attempts.
 */

/**
 * Result of a rate-limiter check.
 */
export type RateLimitCheckResult =
  | { allowed: true }
  | { allowed: false; retryAfterMs: number }

/**
 * Rate limiter used by unlock handlers.
 */
export type RateLimiter = {
  /**
   * Records one attempt for `key` and reports whether it is still allowed.
   *
   * May throw / reject when its backend is unavailable (e.g. Redis down or
   * timed out); the unlock endpoint then answers 503 instead of 429.
   *
   * @param key - Caller-defined bucket (e.g. IP + collection + id).
   */
  check: (key: string) => RateLimitCheckResult | Promise<RateLimitCheckResult>
  /**
   * Clears attempt history for `key` (e.g. after a successful unlock).
   *
   * @param key - Bucket previously used with {@link RateLimiter.check}.
   */
  reset: (key: string) => void | Promise<void>
}

/**
 * Minimal Redis-like client used by {@link createRedisRateLimiter}.
 * Compatible with ioredis / node-redis command wrappers.
 */
export type RedisLike = {
  /**
   * Increments a key; creates it at 0 then increments when missing.
   *
   * @param key - Redis key.
   * @returns New integer value.
   */
  incr: (key: string) => Promise<number>
  /**
   * Sets expiry in milliseconds when the key has no TTL (or always).
   *
   * @param key - Redis key.
   * @param ms - TTL in milliseconds.
   */
  pexpire: (key: string, ms: number) => Promise<unknown>
  /**
   * Returns TTL in milliseconds, or negative when missing / no expire.
   *
   * @param key - Redis key.
   */
  pttl: (key: string) => Promise<number>
  /**
   * Deletes a key.
   *
   * @param key - Redis key.
   */
  del: (key: string) => Promise<unknown>
}
