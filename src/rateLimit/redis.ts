/**
 * Redis-backed unlock rate limiter for multi-instance / serverless hosts.
 */
import type { RateLimitCheckResult, RateLimiter, RedisLike } from './types.js'

/** Default Redis command timeout (fail closed on hang). */
export const DEFAULT_REDIS_COMMAND_TIMEOUT_MS = 1000 as const

/**
 * Options for {@link createRedisRateLimiter}.
 */
export type RedisRateLimiterOptions = {
  /** Redis-like client. */
  redis: RedisLike
  /** Sliding window length in milliseconds. */
  windowMs: number
  /** Maximum allowed attempts per key within the window. */
  maxAttempts: number
  /** Key prefix. Default `payload-pp:rl:`. */
  keyPrefix?: string
  /**
   * Per-command timeout in ms. Default {@link DEFAULT_REDIS_COMMAND_TIMEOUT_MS}.
   * On timeout/failure, {@link RateLimiter.check} rejects (the unlock endpoint answers 503).
   */
  commandTimeoutMs?: number
}

/**
 * Races a promise against a timeout. Rejects on timeout.
 *
 * @param promise - Redis command.
 * @param ms - Timeout milliseconds.
 * @param label - Error label.
 */
async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Redis ${label} timed out after ${String(ms)}ms`))
        }, ms)
      }),
    ])
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer)
    }
  }
}

/**
 * Creates a Redis fixed-window rate limiter (INCR + PEXPIRE).
 * Suitable for multi-instance and serverless unlock abuse control.
 * Commands are time-bounded; `check` rejects on backend error or timeout
 * (never reports `allowed: true`), so unlock fails closed with a 503.
 *
 * @param options - Redis client, window, and max attempts.
 * @returns Async-capable {@link RateLimiter}.
 */
export function createRedisRateLimiter(
  options: RedisRateLimiterOptions,
): RateLimiter {
  const { redis, windowMs, maxAttempts } = options
  const keyPrefix = options.keyPrefix ?? 'payload-pp:rl:'
  const commandTimeoutMs =
    options.commandTimeoutMs ?? DEFAULT_REDIS_COMMAND_TIMEOUT_MS
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new Error('createRedisRateLimiter: windowMs must be a positive number')
  }
  if (!Number.isInteger(maxAttempts) || maxAttempts <= 0) {
    throw new Error(
      'createRedisRateLimiter: maxAttempts must be a positive integer',
    )
  }
  if (!Number.isFinite(commandTimeoutMs) || commandTimeoutMs <= 0) {
    throw new Error(
      'createRedisRateLimiter: commandTimeoutMs must be a positive number',
    )
  }

  return {
    async check(key: string): Promise<RateLimitCheckResult> {
      const redisKey = `${keyPrefix}${key}`
      try {
        const count = await withTimeout(redis.incr(redisKey), commandTimeoutMs, 'incr')
        if (count === 1) {
          await withTimeout(
            Promise.resolve(redis.pexpire(redisKey, windowMs)),
            commandTimeoutMs,
            'pexpire',
          )
        }
        if (count > maxAttempts) {
          const ttl = await withTimeout(
            redis.pttl(redisKey),
            commandTimeoutMs,
            'pttl',
          )
          return {
            allowed: false,
            retryAfterMs: ttl > 0 ? ttl : windowMs,
          }
        }
        return { allowed: true }
      } catch (error) {
        // Backend outage is not a rate-limit decision: surface it so the
        // unlock endpoint answers 503 (not 429) within the command timeout.
        throw error instanceof Error
          ? error
          : new Error('Redis rate limiter backend unavailable')
      }
    },
    async reset(key: string): Promise<void> {
      try {
        await withTimeout(
          Promise.resolve(redis.del(`${keyPrefix}${key}`)),
          commandTimeoutMs,
          'del',
        )
      } catch {
        // Best-effort reset; ignore timeout.
      }
    },
  }
}
