# Rate limit

## Types

```ts
type RateLimitCheckResult =
  | { allowed: true }
  | { allowed: false; retryAfterMs: number }

type RateLimiter = {
  check(key: string): RateLimitCheckResult | Promise<RateLimitCheckResult>
  reset?(key: string): void | Promise<void>
}
```

## Factories

| Export | When to use |
| --- | --- |
| `createRateLimiter` / `createMemoryRateLimiter` | Single process |
| `createRedisRateLimiter` | Multi-instance / serverless |

### `createRedisRateLimiter(options)`

| Option | Required | Notes |
| --- | --- | --- |
| `redis` | yes | `RedisLike` (`incr`, `pexpire`, `pttl`, `del`) |
| `windowMs` | yes | Positive finite ms |
| `maxAttempts` | yes | Positive integer |
| `keyPrefix?` | | Default `payload-pp:rl:` |
| `commandTimeoutMs?` | | Per-command timeout, default `1000`. A timeout or Redis error makes `check` reject, so unlock fails closed with **503** (never 500, never allowed through). Applies within `commandTimeoutMs` per command |

Recipe: [Redis rate limiting](/recipes/redis).

## Keys, responses and trade-offs

The unlock endpoint keys the limiter on `<collection>:<canonical String(doc.id)>`. IP addresses and `X-Forwarded-For` / `X-Real-IP` are never used (they are spoofable), so there is nothing to configure for trusted proxies. Different spellings of an id (`06`, `6.0`) share one bucket.

A blocked attempt answers **429** with a `Retry-After` header in seconds. 429 only ever means real rate limiting: a limiter whose `check` throws or rejects (Redis down, timeout, or your own limiter) makes unlock answer **503** `{"ok":false,"error":"Unlock temporarily unavailable"}` instead. Ids that do not exist share one bucket, `<collection>:__missing__`.

The memory limiter drops expired keys (a sweep every 64 checks, or when more than 1024 keys are held) so a flood of distinct ids cannot grow it without bound. It also has a diagnostic `size()` that is not part of the `RateLimiter` type. It is still per process: use Redis for more than one instance.

**Trade-off:** because the bucket is per document, anyone who can reach the unlock endpoint can burn a document's attempts and lock legitimate visitors out of unlocking it for the rest of the window (denial of service). Use a shared Redis limiter, monitor 429 rates per document, and rate-limit abusive clients at your edge.
