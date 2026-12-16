/**
 * In-memory sliding-window rate limiter (single process only).
 */
import type { RateLimitCheckResult, RateLimiter } from './types.js'

/**
 * Options for {@link createMemoryRateLimiter}.
 */
export type MemoryRateLimiterOptions = {
  /** Sliding window length in milliseconds. */
  windowMs: number
  /** Maximum allowed attempts per key within the window. */
  maxAttempts: number
}

/**
 * In-memory limiter with a diagnostic size helper.
 */
export type MemoryRateLimiter = RateLimiter & {
  /** Diagnostic: number of keys currently tracked (expired keys swept lazily). */
  size: () => number
}

/** Sweep expired keys every this many checks. */
const SWEEP_EVERY_CHECKS = 64
/** Also sweep whenever the map grows past this many keys. */
const SWEEP_SIZE_THRESHOLD = 1024

/**
 * Creates an in-memory sliding-window rate limiter.
 * shortcut: single-process only — use createRedisRateLimiter for multi-instance / serverless.
 *
 * @param options - Window size and max attempts per key.
 * @returns Limiter with check/reset.
 */
export function createMemoryRateLimiter(
  options: MemoryRateLimiterOptions,
): MemoryRateLimiter {
  const { windowMs, maxAttempts } = options
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new Error('createMemoryRateLimiter: windowMs must be a positive number')
  }
  if (!Number.isInteger(maxAttempts) || maxAttempts <= 0) {
    throw new Error(
      'createMemoryRateLimiter: maxAttempts must be a positive integer',
    )
  }

  /** @type {Map<string, number[]>} */
  const attempts = new Map<string, number[]>()

  let checks = 0
  const sweep = (now: number): void => {
    for (const [k, times] of attempts) {
      const last = times[times.length - 1]
      if (last === undefined || now - last >= windowMs) attempts.delete(k)
    }
  }

  return {
    size(): number {
      sweep(Date.now())
      return attempts.size
    },
    check(key: string): RateLimitCheckResult {
      const now = Date.now()
      checks += 1
      if (checks % SWEEP_EVERY_CHECKS === 0 || attempts.size > SWEEP_SIZE_THRESHOLD) {
        sweep(now)
      }
      const prior = attempts.get(key) ?? []
      const recent = prior.filter((t) => now - t < windowMs)
      if (recent.length >= maxAttempts) {
        const oldest = recent[0] ?? now
        attempts.set(key, recent)
        return { allowed: false, retryAfterMs: Math.max(0, windowMs - (now - oldest)) }
      }
      recent.push(now)
      attempts.set(key, recent)
      return { allowed: true }
    },
    reset(key: string): void {
      attempts.delete(key)
    },
  }
}
