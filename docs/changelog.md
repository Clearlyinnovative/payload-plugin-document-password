# Changelog

## 0.1.2 (2026-12-16)

Follow-up release from the independent re-review of 0.1.1 (finding ids prefixed "R2"). It contains breaking changes; read [Migration](/migration) first.

### Security

- Disallowed public query predicates are now rejected instead of silently dropped (R2 M-3). Readers who are not whitelisted, including server Local API calls with no `user` and no internal context, may filter, sort or select distinct values on a protected collection only by `id`, `createdAt`, `updatedAt`, `_status`, `passwordProtection.enabled` and paths under a `publicFields` entry. Anything else answers HTTP 400 (`Password-protected content: filtering on "<path>" is not allowed...`) and never echoes the compared value. The rule also covers relationships, uploads, the `joins` argument and bulk update/delete `where`.
- Password writes are whitelist-gated (R2 M-2). A create or update that includes `passwordProtection.password` (a password, `''` or `null`) by a non-whitelisted user answers 403. Local API calls with no `user`, or with `context: { documentPasswordInternal: true }`, stay trusted.
- Any response in which a protected document passes the gate, including population from other collections or globals, now carries `Cache-Control: private, no-store` and `Vary: Cookie` (R2 L-6).
- A failing rate-limiter backend (Redis error or timeout, or a custom limiter that throws) now answers 503 instead of 429 (R2 M-1); the limiter's memory no longer grows without bound (R2 L-5).

### Breaking

- Disallowed public `where` / `sort` / distinct paths answer 400 instead of being dropped (R2 M-3). Slug and title lookups over REST or GraphQL need `publicFields: ['slug']` (or a gated server helper).
- Server Local API reads with no `user` and no internal context now count as unprivileged for filters (R2 M-3). Use `findPasswordGated*` / `withPasswordGate*`, pass a privileged `user`, or pass `context: { documentPasswordInternal: true }` and gate the result yourself.
- Writing `passwordProtection.password` requires a whitelisted user or trusted server code (R2 M-2).
- `trustedOrigins` is required in the TypeScript type (R2 L-3). An empty list logs a `console.warn` at init; production init still throws.
- `tokenExpiration` and `shareLinkExpiration` must be positive integers of at most 2592000 seconds; fractional values now throw (R2 L-4).
- The stub shape changed (R2 L-7): timestamps, `_status`, dates, numbers, selects and optional fields are omitted instead of `''`; required text-like fields stay `''` and required arrays/blocks are `[]`.
- Rate-limiter outages answer 503 (R2 M-1); alerting on 429 as an outage signal must move to 503.

### Added

- `publicFields: string[]` option (R2 M-3): top-level fields anyone may filter and sort on, kept unredacted on locked stubs. A field cannot also be in `encryptFields`.
- Versions and drafts work (R2 H-1): the version wrapper is readable, unprivileged readers get stubbed `version` objects, whitelisted users and admins get full versions, and the admin Versions view works for privileged users.
- The gated loaders (`findPasswordGatedByID`, `findPasswordGated`, `withPasswordGateByID`, `withPasswordGateFind`) decrypt `encryptFields` for unlocked or whitelisted readers, apply the plugin-configured `whitelistUsers` and `cookiePrefix`, gate nested protected docs, and accept an async `whitelistUsers` (R2 H-2, R2 D-3). `getPasswordGatedDoc` takes optional `payload` and `encryptFields`.
- The doctor no longer flags files that only forward to the plugin's `/unlock`, `/lock` or `/share/redeem` URLs (R2 M-4). The share recipe now shows registering the mint endpoint.
- Memory limiter sweeps expired keys and exposes a diagnostic `size()`; missing document ids share one bucket `<collection>:__missing__` (R2 L-5).

### Fixed

- Version reads no longer return 500 and the admin Versions tab no longer 404s (R2 H-1).
- The Next.js page recipe no longer renders ciphertext to unlocked visitors when `encryptFields` is set (R2 H-2).
- Docs (R2 D-1 to D-5, L-1, L-2): shipped README, CHANGELOG and MIGRATION have no links to files outside the tarball; the security page no longer lists versions as a non-goal; share redeem is documented as not checking `Origin`, and unlock/lock as comparing a normalised `Origin` with a `Referer` fallback; the comparison chart and untested competitor claims are gone; `payload generate:types` is documented; the Next.js samples map only Payload's `NotFound` to a 404.

## 0.1.1 (2026-12-15)

Security hardening release from the 2026-12 review. It contains breaking changes; read [Migration](/migration) first.

### Security

- Select/populate and `encryptFields` bypass closed: the gate runs on every read path, so a restricted `select` can no longer return locked or decrypted content (CRITICAL-1, CRITICAL-2).
- Query oracles closed. Readers who are not whitelisted may filter protected collections only on `id`, `createdAt`, `updatedAt`, `_status`, `passwordProtection.enabled` and sort only on `id`, `createdAt`, `updatedAt`, across find, findByID, count, findDistinct and versions (HIGH-1). Non-protected collections can no longer filter or sort through a relationship, upload or join into non-allowlisted fields of a protected collection.
- Unlock rate limit is keyed on `<collection>:<canonical document id>` only. `X-Forwarded-For` is never used and id spellings (`06`, `6.0`) share one bucket (HIGH-2, HIGH-3). The per-document bucket means an attacker can lock out a document's unlock for the window; documented trade-off (LOW-1).
- `passwordProtection.hash` and `.version` are server-controlled; client-supplied values are ignored (MEDIUM-2).
- Lock endpoint now checks Origin like unlock (MEDIUM-1).
- Tokens are domain-separated (`typ: 'unlock'` vs `typ: 'share'`) and must have canonical base64url signatures (LOW-4).
- Share redeem sets an unlock cookie that expires exactly when the share link does (LOW-5).
- Every read of a protected collection sends `Cache-Control: private, no-store` and `Vary: Cookie` (LOW-3).
- Public, missing and wrong-password unlock attempts all answer the same `401` (LOW-9).

### Breaking

- `trustedOrigins` is required in every environment. An empty list now makes unlock and lock answer 403 everywhere (it used to disable the check outside production) (MEDIUM-8).
- Unlock cookies issued by 0.1.0 are rejected once (new token purpose claim); visitors re-enter the password.
- `enabled: false` alone is honoured only for whitelisted users. Server code that clears protection must send `passwordProtection: { password: '' }`.
- `where`/`sort` restrictions above apply to readers who are not whitelisted.
- `payload` is a required peer dependency (was optional).
- Token lifetimes (`tokenExpiration`, `createUnlockToken`, `createShareLink`) must be positive integers of at most 30 days (`MAX_TOKEN_TTL_SECONDS`) (LOW-6).
- An unknown slug in `collections` now throws on init (MEDIUM-7).
- `docs/` is no longer shipped in the npm tarball (LOW packaging).

### Added

- `passwordProtected` virtual read-only boolean on every protected collection, selectable in GraphQL and REST (MEDIUM-4).
- `createPasswordProtectionFields({ whitelistUsers })` option.
- `isPrivilegedUnlockUser({ user })` (with optional `doc`) and the `PrivilegedUnlockUserArgs` type; `MAX_TOKEN_TTL_SECONDS` export.
- `Retry-After` header on 429; unlock answers 503 (never 500) when the limiter backend fails; Redis limiter `commandTimeoutMs` (default 1000 ms) (LOW-2, MEDIUM-5).
- Doctor findings `C-MINT-AUTH` and `C-INTERNAL-CONTEXT-PUBLIC`; `C-BOOL-USER` also matches `!!user`. Comments and imports no longer count as gating, call sites are checked individually and `const` slug aliases are resolved (MEDIUM-6).
- MIT `LICENSE` in the tarball; programmatic lock and migration documentation.

### Deprecated

- `assertSameOrigin` remains exported from the root entry for 0.1.x compatibility but is an internal helper and will be removed in 0.2. It returns `true` for an empty list, so it is not a CSRF check on its own; the plugin's unlock/lock endpoints fail closed on an empty `trustedOrigins` themselves.

### Fixed

- `enabled: true` without a password and without a stored hash is rejected with a 400 instead of locking the document with no way in (MEDIUM-3).
- `formatClearUnlockSetCookieHeader(name)` works with a single argument (LOW-7).
- Admin password inputs have accessible labels (LOW-8).
- Docs: copy-paste samples now typecheck (HIGH-4), the share-mint recipe requires `isPrivilegedUnlockUser` (HIGH-5), the whitelist example keeps admins working with `createWhitelistUsers` (HIGH-6), install instructions no longer point at an unreachable `github:` repository, and the Next.js example returns 404 for an unknown id.
- Removed changelog claims that were not true of 0.1.0 (see the corrected 0.1.0 notes below).

## 0.1.0

- Initial Payload 3 per-document password plugin
- scrypt password hashes; HMAC unlock cookies (never plaintext)
- afterRead gate, unlock/lock endpoints, share redeem links
- Optional at-rest field encryption (`encryptFields`)
- Memory + Redis rate limit adapters
- `findPasswordGatedByID` / Next `withPasswordGateByID` helpers (internal context + single visitor gate)
- React `UnlockForm` / `useDocumentUnlock` (optional peer)
- Admin `PasswordProtectionField` auto-registered on the group (+ list Cell badge)
- `PasswordProtectionAdmin` / `PasswordLockBadge` helpers for custom UIs
- Consumer `document-password-doctor` + CI workflow
- Official-style `dev/` sandbox (unlock + share mint/preview redeem) + VitePress documentation site
- Share mint recipe: load docs with `DOCUMENT_PASSWORD_INTERNAL_CONTEXT` so `passwordProtection.version` is visible
- Security: select forces `passwordProtection` for the gate; where strips content-field oracles for anonymous reads; unlock rate limit is `collection:id` (ignores XFF). Several of these did not behave as described in 0.1.0; they are fixed in 0.1.1.
- Locked stubs, share redeem cookie lifetime and the Redis limiter timeout were announced in 0.1.0 but only behave as described from 0.1.1
