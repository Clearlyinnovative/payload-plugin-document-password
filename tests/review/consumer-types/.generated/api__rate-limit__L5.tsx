type RateLimitCheckResult =
  | { allowed: true }
  | { allowed: false; retryAfterMs: number }

type RateLimiter = {
  check(key: string): RateLimitCheckResult | Promise<RateLimitCheckResult>
  reset?(key: string): void | Promise<void>
}
// api/rate-limit.md:5
export {}
