# Migration

## Upgrading from 0.1.1 to 0.1.2

0.1.2 closes the findings of the second review. Work through this list before deploying:

1. **Disallowed public filters now answer 400.** Anonymous visitors, non-whitelisted users and server Local API calls with no `user` may filter, sort or select distinct values on a protected collection only by `id`, `createdAt`, `updatedAt`, `_status`, `passwordProtection.enabled` and `publicFields` paths. In 0.1.1 other predicates were silently dropped; now the request fails with HTTP 400 and a message that names the path (never the compared value). Search your front end for `where[...]` and `sort=` on protected collections.
2. **Slug lookups need `publicFields`.** Add `publicFields: ['slug']` (top-level field names, no dots, not `encryptFields`, not `passwordProtection`) so `where[slug][equals]=about` works. Remember that a public field's value is visible even on locked stubs.
3. **Server Local API reads without a `user` are unprivileged for filters.** `payload.find({ collection: 'pages', where: { slug: ... } })` in an RSC or route handler now fails unless the field is public. Use `findPasswordGated` / `withPasswordGateFind` (they load with the internal context and gate each result), or pass a privileged `user`, or `context: { documentPasswordInternal: true }` and gate the output yourself.
4. **Password writes need a whitelisted user.** Updates that include `passwordProtection.password` (a value, `''` or `null`) answer 403 for everyone else. Local API calls with no `user` stay trusted (migrations, scripts). Also lock down `access.update` on protected collections.
5. **`trustedOrigins` is required in the type.** TypeScript now rejects a config without it; an empty list logs a `console.warn` at init and every unlock/lock answers 403. Production init throws on an empty list.
6. **TTLs must be integers.** `tokenExpiration` and `shareLinkExpiration` accept only positive integers up to 2592000. Validate the `ttlSeconds` your mint endpoint accepts (see the share-links recipe).
7. **Stub shape.** Stubs are `{ id, passwordProtected: true, ...publicFields }` plus `''` for required text-like fields and `[]` for required arrays/blocks. Timestamps, `_status`, dates, numbers, selects and optional fields are omitted (null in GraphQL). Do not call `new Date(stub.updatedAt)`; branch on `passwordProtected` first.
8. **Rate-limiter outages answer 503, not 429.** Redis errors and timeouts (and a custom limiter that throws) now answer 503 `{"ok":false,"error":"Unlock temporarily unavailable"}`. 429 now means real rate limiting only.
9. **Gated helpers decrypt `encryptFields`.** If you worked around ciphertext in RSC output, remove the workaround. The helpers also pick up the plugin-configured `whitelistUsers` and `cookiePrefix`; you no longer need to pass them.
10. **Versions and drafts are supported.** Unprivileged readers see stubbed `version` objects; whitelisted users and admins see full versions.
11. **Next.js samples.** Replace `.catch(() => notFound())` with a catch that maps only Payload's `NotFound` to `notFound()` and rethrows the rest. Run `npx payload generate:types` after adding the plugin.

## Upgrading from 0.1.0 to 0.1.1

0.1.1 is a security release with behaviour changes. Work through this list before deploying:

1. **`trustedOrigins` is required everywhere.** An empty list used to disable the CSRF check outside production; now unlock and lock answer 403 in every `NODE_ENV`. Set it to the exact page Origins (scheme + host + port) in every environment, including local development and CI.
2. **Existing unlock cookies are invalidated once.** Tokens now carry a purpose claim (`typ: 'unlock'`); cookies issued by 0.1.0 are rejected and visitors re-enter the password. No data migration is needed.
3. **`enabled: false` semantics.** `enabled: false` alone is honoured only for whitelisted users. Server code that removes protection must send `passwordProtection: { password: '' }`. Also, `passwordProtection.hash` and `.version` can no longer be written by clients; `enabled: true` needs a password (or an existing hash), otherwise the write is a 400.
4. **`where` / `sort` restrictions.** Readers who are not whitelisted can filter protected collections only on `id`, `createdAt`, `updatedAt`, `_status`, `passwordProtection.enabled`, and sort only on `id`, `createdAt`, `updatedAt`. Other collections cannot filter or sort through a relationship into protected fields (except `id`, `createdAt`, `updatedAt`, `passwordProtection.enabled`). Queries that relied on this lose those predicates for public readers (0.1.1 dropped them silently; since 0.1.2 they answer 400, see above).
5. **`payload` is a required peer dependency** (`^3.0.0`).
6. **Token TTL ceiling.** `tokenExpiration`, `createUnlockToken` and `createShareLink` `ttlSeconds` must be positive integers of at most 30 days (2592000, `MAX_TOKEN_TTL_SECONDS`). Larger values now throw.
7. **Unknown collection slugs throw** on init (`documentPasswordPlugin: unknown collection "<slug>"`). Fix typos in `collections`.
8. **Docs are not in the tarball.** The documentation site lives in the repository only.
9. **Share minting.** Guard mint code with `isPrivilegedUnlockUser({ user: req.user })`, sign with `req.payload.secret`, and drop `showHiddenFields: true`. Custom `whitelistUsers` functions replace the default: wrap them in `createWhitelistUsers` so admins keep working.
10. **Caching.** Protected-collection reads now carry `Cache-Control: private, no-store` and `Vary: Cookie`; do not override this at a CDN.

The package is not on npm yet: install from the tarball (`npm pack`, then `npm install ./clearlyinnovative-payload-plugin-document-password-<version>.tgz`).

# Migration from `payload-plugin-password-protection@0.0.2`

The old Express-era plugin stored weak/plaintext secrets and often bypassed locks for any authenticated user. This package does **not** read the old cookie or field format.

## Steps

1. Install `@clearlyinnovative/payload-plugin-document-password` (from a tarball until it is published; see [Install](/guide/install)) and remove the old plugin from `plugins`.
2. Add `documentPasswordPlugin({ collections: ['your-slug'], trustedOrigins: ['https://your.app'] })`.
3. Map old per-document passwords: for each locked doc, set a **new** password in admin, or lock from code with `payload.update({ collection, id, data: { passwordProtection: { password: 'new-pass' } } })` (see [Fields](/api/fields)). Do not copy old plaintext cookie values.
4. Replace front-end unlock calls with `POST /api/{collection}/{id}/unlock` and `credentials: 'include'`, or use `UnlockForm` from `@clearlyinnovative/payload-plugin-document-password/client`.
5. On Next.js / RSC public paths, use `withPasswordGateByID` / `findPasswordGatedByID` instead of raw `payload.findByID`.
6. Run `npx document-password-doctor .` and fix every FAIL.
7. Make sure `trustedOrigins` lists your page origin; an empty list refuses all unlocks.
8. Deploy with HTTPS; confirm unlock `Set-Cookie` is HttpOnly (and Secure in production).

## Not carried over

- Express middleware hooks
- Plaintext password cookies
- `Boolean(user)` unlock bypass

```mermaid
flowchart LR
  Old[Old 0.0.2 plugin] -->|remove| Gone[Out of config]
  New[documentPasswordPlugin] --> Fields[New passwordProtection fields]
  Fields --> Rekey[Re-set passwords]
  Rekey --> Front[New unlock + gated loaders]
  Front --> Doctor[document-password-doctor]
```
