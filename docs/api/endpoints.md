# Endpoints

## Portable unlock core

| Export | Role |
| --- | --- |
| `handleUnlockAttempt` | Verify password, rate limit, Origin; return success/failure + cookie value |
| `handleLock` | Origin/Referer-checked; returns clear-cookie instructions |
| `createUnlockEndpoints` | Descriptor factory (path + method + handler) |
| `createRateLimiter` | Default in-memory limiter factory used by unlock |

### `handleUnlockAttempt` results

| Result | Meaning |
| --- | --- |
| Success | `{ ok: true, token, ... }` — host sets Set-Cookie; **no** body token leak in Payload handlers |
| Failure | Generic errors for bad password / rate limit / origin — do not reveal hash |

### Status codes

| Status | When |
| --- | --- |
| `200` | Password correct (`{ ok: true }`, token only in `Set-Cookie`) |
| `401` | Wrong password, public (unprotected) document, or missing document — all return the same `{"ok":false,"error":"Invalid password"}` so the endpoint is not an existence oracle |
| `403` | `trustedOrigins` empty, or the `Origin` (normalised, trailing slash ignored) is not in the list. With `Origin` absent, a `Referer` from a trusted origin is accepted; with neither header the request is refused. Share redeem does not check `Origin` |
| `429` | Rate limited; carries a `Retry-After` header (seconds). Only ever means real rate limiting |
| `503` | `{"ok":false,"error":"Unlock temporarily unavailable"}`: the limiter backend failed or timed out (Redis error, `commandTimeoutMs`, or a custom limiter that throws). Never a `500`; the attempt is not allowed through; no `Retry-After` |

The unlock cookie is named `payload-pp.<collection>.<canonicalId>` (prefix configurable via `cookiePrefix`). The rate-limit bucket is `<collection>:<String(doc.id)>` in canonical form, so `06` and `6.0` share the bucket of `6`. Ids that do not exist share a single bucket `<collection>:__missing__`; whether a document exists is already visible through a normal read.

## Payload-shaped handlers

| Export | Role |
| --- | --- |
| `createPayloadUnlockEndpoints` | Builds Payload collection endpoints with Set-Cookie |
| `DOCUMENT_PASSWORD_INTERNAL_CONTEXT` | Context key for internal bypass when needed by plugin internals |

### Injected paths (per collection)

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/:id/unlock` | Unlock |
| `POST` | `/:id/lock` | Clear cookie |
| `GET` | `/:id/share/redeem` | Share redeem (if `enableShareLinks`) |

Types: `CreatePayloadUnlockEndpointsOptions`, `PayloadEndpointRequest`, `PayloadUnlockEndpoint`.
