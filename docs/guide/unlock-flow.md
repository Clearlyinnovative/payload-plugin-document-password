# Unlock flow

## Sequence

```mermaid
sequenceDiagram
  participant V as Visitor
  participant API as Payload API
  participant P as Plugin gate
  participant U as Unlock endpoint

  V->>API: GET /api/pages/:id
  API->>P: afterRead
  P-->>V: stub { id, passwordProtected: true }
  V->>U: POST /api/pages/:id/unlock { password }
  U->>U: verify hash, rate limit, Origin
  U-->>V: 200 { ok: true } + Set-Cookie HMAC token
  V->>API: GET /api/pages/:id Cookie
  API->>P: afterRead verifies token
  P-->>V: full document
```

## Steps in words

1. A public read of a locked document returns a stub: `{ id, passwordProtected: true, ...publicFields }`. Required text-like fields (text, textarea, email, code) are `''` and required array/blocks fields are `[]`, so GraphQL non-null fields resolve. Timestamps, `_status`, dates, numbers, selects and optional fields are omitted (null in GraphQL). Required selects, numbers and rich text are not faked, so selecting one on a locked document in GraphQL errors.
2. The client `POST`s the password to `POST /api/{collection}/:id/unlock` with `credentials: 'include'`.
3. On success, the response is **200** with `{ ok: true }` and a **signed** unlock `Set-Cookie`. The cookie value is never the plaintext password.
4. The client refetches the document with that cookie. The gate returns the full document when the token verifies for that collection, id, and password version.

`POST /api/{collection}/:id/lock` clears the scoped unlock cookie for that document.

## Raw `fetch` (if you are not using UnlockForm)

```ts
await fetch(`/api/pages/${id}/unlock`, {
  method: 'POST',
  credentials: 'include',
  headers: {
    'Content-Type': 'application/json',
    // Browser sets Origin automatically on same-origin POSTs.
  },
  body: JSON.stringify({ password }),
})
// then reload / refetch the document
```

Put `https://your.app` (the page origin) in `trustedOrigins`. The list is required in every environment: with an empty list unlock and lock answer 403 (init also logs a warning, and throws in production).

The `Origin` header is compared after normalisation, so a trailing slash is ignored. When `Origin` is absent, a `Referer` whose origin is trusted is accepted; with neither header, or with a foreign one, the request answers 403. This applies to unlock and lock only: share redeem is a GET capability link opened by navigation and does not check `Origin` (see [Share links](/recipes/share-links)).

## Same-origin vs split hosts

| Setup | What to do |
| --- | --- |
| Next + Payload on one host (usual) | Works with `credentials: 'include'` and `trustedOrigins: ['https://your.app']` |
| Frontend on `www`, API on `api` | Set cookie `Domain` via your host’s cookie options if you fork Set-Cookie; add both origins to `trustedOrigins`; configure CORS carefully |

Default cookie flags do not set `Domain` (host-only). For cross-subdomain unlock, pass `domain` into `buildUnlockCookieOptions` when you own the Set-Cookie path.

## Cookie claims

| Claim | Meaning |
| --- | --- |
| `collection` | Collection slug |
| `id` | Document id |
| `version` | Password version at unlock time |
| `exp` | Unix expiry |

Password change or clear bumps `version` → old cookies fail. Tokens also carry a purpose (`typ: 'unlock'`); share tokens (`typ: 'share'`) are rejected as cookies. The cookie is named `payload-pp.<collection>.<canonicalId>`.

## Responses

| Status | Meaning |
| --- | --- |
| `200` | Unlocked (`{ ok: true }` + `Set-Cookie`) |
| `401` | `{"ok":false,"error":"Invalid password"}` for a wrong password, a public document and a missing document alike |
| `403` | Empty `trustedOrigins`, or a foreign `Origin` (or, with `Origin` absent, a foreign or missing `Referer`) |
| `429` | Too many attempts for that document; read `Retry-After` (seconds). Only ever means real rate limiting |
| `503` | `{"ok":false,"error":"Unlock temporarily unavailable"}`: the rate-limiter backend failed or timed out (no `Retry-After`) |

## GraphQL and REST clients

A locked document is a stub, so GraphQL clients should not rely on fields being present: required text fields come back as `''`, required arrays as `[]`, and everything else as `null`. Every protected collection exposes a read-only virtual `passwordProtected` boolean (`false` on full documents) that you can select explicitly:

```graphql
query {
  Page(id: 1) {
    id
    title
    passwordProtected
  }
}
```

Branch on `passwordProtected` to show the unlock form. Responses for protected collections are `Cache-Control: private, no-store` with `Vary: Cookie`; do not cache them at a CDN.

## Cookie flags

| Flag | Behavior |
| --- | --- |
| `HttpOnly` | Always |
| `SameSite` | `Lax` (default) |
| `Secure` | On when `NODE_ENV=production` |
| `Path` | `/` |
| `Domain` | Optional — only if you set it |

## Client shortcut

Prefer the composed Next page in [Next.js & Local API](/guide/nextjs) (stub → `UnlockForm` → refresh).

```tsx
import { UnlockForm } from '@clearlyinnovative/payload-plugin-document-password/client'

export function Unlock({ id, router }: { id: string; router: { refresh(): void } }) {
  return <UnlockForm collection="pages" id={id} onUnlocked={() => router.refresh()} />
}
```

See [Client API](/api/client).
