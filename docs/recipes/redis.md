# Redis rate limiting

## Why

The default in-memory limiter is **per Node process**. On multiple instances or serverless, an attacker can spray unlock attempts across instances and bypass the intended cap.

Use Redis when you run more than one process that handles unlock.

```mermaid
flowchart LR
  subgraph Bad["Multi-instance + memory limiter"]
    A1[Instance A: 5 attempts]
    A2[Instance B: 5 attempts]
    A1 --> X[10 attempts allowed]
    A2 --> X
  end
  subgraph Good["Shared Redis limiter"]
    B1[Instance A]
    B2[Instance B]
    R[(Redis INCR)]
    B1 --> R
    B2 --> R
    R --> Y[Cap shared: 5 / window]
  end
```

## Recipe

```bash
npm install ioredis
```

```ts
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
```

## Client contract

`createRedisRateLimiter` needs a Redis-like client:

```ts
type RedisLike = {
  incr(key: string): Promise<number>
  pexpire(key: string, ms: number): Promise<unknown>
  pttl(key: string): Promise<number>
  del(key: string): Promise<unknown>
}
```

`ioredis` satisfies this: the sample above (`createRedisRateLimiter({ redis: new Redis(url) })`) is compiled in this repository's docs typecheck against the `ioredis` package. It is not a dependency of this plugin; install it yourself. Many other wrappers satisfy the shape too. Keys use a fixed window (`INCR` + `PEXPIRE` on first hit).

## Defaults vs Redis

| Concern | Memory (`createMemoryRateLimiter` / default) | Redis |
| --- | --- | --- |
| Single Node process | Correct | Correct |
| Multiple processes | Cap is per process | Cap is shared |
| Serverless cold starts | New empty map | Shared |
| Extra infrastructure | None | Redis required |

## Operational tips

- Align `windowMs` / `maxAttempts` with product UX (default spirit: 5 / 60s).
- Redis errors and timeouts fail closed: `check` rejects, and unlock answers **503** `{"ok":false,"error":"Unlock temporarily unavailable"}` (never a 500, never allowed through, no `Retry-After`) within `commandTimeoutMs` (default 1000 ms per command). A custom limiter that throws gets the same 503. Alert on 503s from unlock: that is the outage signal.
- **429** now means only real rate limiting, with a `Retry-After` header (seconds).
- Ids that do not exist share one bucket, `<collection>:__missing__`, so probing random ids cannot create unbounded keys. The in-memory limiter also sweeps expired keys.
- The bucket is `<collection>:<canonical document id>`, never the client IP, so `X-Forwarded-For` and trusted-proxy settings do not matter. The trade-off is that anyone can exhaust a document's attempts and temporarily stop real visitors unlocking it (denial of service). Monitor 429 rates per document and add edge rate limiting for abusive clients.
- Do not disable rate limiting in production to “fix unlock flakes.”
