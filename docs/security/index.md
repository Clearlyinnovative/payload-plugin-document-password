# Security

Security-first notes for the Payload document password plugin.

```mermaid
flowchart TB
  subgraph InScope
    T1[Read locked body without proof]
    T2[Steal plaintext password]
    T3[Reuse cookie after password change]
    T4[Brute-force unlock]
    T5[CSRF unlock]
    T6[Expose hash via API]
    T7[Boolean user bypass]
  end
  subgraph Controls
    C1[scrypt hash]
    C2[HMAC cookie + version]
    C3[Rate limit]
    C4[trustedOrigins]
    C5[hash field access deny]
    C6[capability whitelist]
    C7[doctor CLI]
  end
  T1 --> C2
  T2 --> C1
  T3 --> C2
  T4 --> C3
  T5 --> C4
  T6 --> C5
  T7 --> C6
  T1 --> C7
```

Also see the [comparison matrix](/security/comparison).

## Threat model

Assumed:

- Attackers can call public REST/GraphQL and unlock endpoints.
- Attackers can forge or replay cookies they do not hold a valid signature for.
- Attackers may attempt cross-site requests against unlock endpoints.
- Operators use Payload Local API in Next.js / server components and may hand a Local API result loaded with a privileged `user` or the internal context straight to a visitor.
- Document editors are trusted to set passwords; random authenticated site users are not. Writes that include `passwordProtection.password` require a whitelisted user (403 otherwise).

In scope threats:

- Reading locked document body without a correct password or valid unlock cookie
- Stealing plaintext passwords from the database or from cookies
- Reusing an unlock cookie after the password changes
- Brute-forcing unlock with many attempts
- CSRF-style unlock from an untrusted origin
- Exposing the stored password hash through normal field/API reads
- Bypassing the gate because “a user exists” (`Boolean(user)`)

Out of band but relevant:

- Compromised `payload.secret` lets an attacker forge signed unlock tokens
- Host wiring that skips the plugin’s Origin check or rate limiter weakens endpoint protections
- Media and file URLs are not gated

## Read path, writes and rate limits

- **Select:** on read, `beforeOperation` always includes `passwordProtection` when `select` is present so the afterRead gate can run; the group is stripped from the response if the caller did not select it.
- **Where / sort oracle:** unprivileged readers (anonymous, non-whitelisted users, and server Local API calls with no `user` and no internal context) may filter, sort or select distinct values on a protected collection only by `id`, `createdAt`, `updatedAt`, `_status`, `passwordProtection.enabled` and paths rooted at a `publicFields` entry. Anything else answers **400**, with a message that names the path and never the compared value. Predicates are not silently dropped and there is no "exclude locked docs" rewrite, so a query cannot probe locked content by comparing hidden values. This applies to find, findByID, count, findDistinct and the versions operations over REST, GraphQL and the Local API. Collections that are **not** protected cannot filter or sort through a relationship, upload or join (at any depth, through groups, arrays, blocks, tabs and polymorphic relations), the `joins` argument, or bulk update/delete `where`, into non-allowlisted fields of a protected collection, for example `posts?where[page.body]` (a 400; `page.slug` works if `slug` is a public field). `publicFields` values are public even for locked documents: list only fields you are happy to expose. Prefer `encryptFields` as defense in depth.
- **Versions and drafts:** the version wrapper (`id`, `parent`, `createdAt`, `updatedAt`, `latest`) is readable, but unprivileged readers get each `version` object stubbed, and the unlock cookie never unlocks history. Only whitelisted users, admins and the internal context read full versions (with `encryptFields` decrypted and the hash stripped), so the admin Versions view works for privileged users. A snapshot saved while protection was disabled is returned as saved, since it was public then. The version `where`/`sort` allowlist for unprivileged readers is `id`, `parent`, `latest`, `autosave`, `createdAt`, `updatedAt`, `version._status`, `version.<publicField>` and `version.passwordProtection.enabled`.
- **Caching:** any response in which a protected document passes the gate carries `Cache-Control: private, no-store` and `Vary: Cookie`. That includes responses of other collections or globals that populate a protected document (for example `/api/posts?depth=1`), not only reads of the protected collection itself. Do not cache these routes at a CDN, and render Next pages that read gated documents dynamically.
- **Server-controlled hash and version:** `passwordProtection.hash` and `passwordProtection.version` are not client writable. Values sent over REST, GraphQL, the admin or the Local API are ignored; only an explicit `passwordProtection.password` changes protection (non-empty string: hash, enable, bump version; `''` or `null`: clear, disable, bump version). `enabled: true` without a password and without a stored hash is a 400. `enabled: false` alone is honoured only for whitelisted users. Any create or update that includes `passwordProtection.password` (a new password, `''` or `null`) requires a whitelisted user and otherwise answers **403** without echoing content; trusted server code (Local API with no `user`, or `context: { documentPasswordInternal: true }`) is exempt. Other field edits by non-whitelisted users are unaffected, so still lock down `access.update` on protected collections.
- **Unlock rate limit:** buckets are document-scoped, `<collection>:<canonical String(doc.id)>` (so `06` and `6.0` share one bucket). `X-Forwarded-For` / `X-Real-IP` are never used (spoofable). A blocked attempt answers `429` with a `Retry-After` header (seconds); a failing limiter backend (Redis error or timeout, or a limiter that throws) answers `503`, never `500` and never allows the attempt. Ids that do not exist share one bucket (`<collection>:__missing__`).
- **Limiter trade-off (DoS):** because the bucket is per document and not per client, an attacker who can reach the endpoint can use up a document's attempts and lock out legitimate visitors from unlocking it for the rest of the window. This is a denial-of-service trade-off chosen over spoofable IP keys. Use the Redis limiter, monitor 429 rates per document, and add edge rate limiting.
- **No existence oracle:** a public document, a missing document and a wrong password all answer `401 {"ok":false,"error":"Invalid password"}`.

## Doctor (consumer apps only)

`document-password-doctor` reviews **your Payload app**, not this plugin repo.

```bash
npx document-password-doctor /path/to/your-app
```

Per opted-in collection it:

- Confirms a local `slug: '<collection>'` config exists
- Reviews that config (custom endpoints, afterRead, public `access.read`, versions/drafts, depth)
- Maps every app file that loads or returns those docs
- Requires a gated loader (`getPasswordGatedDoc` / `findPasswordGated*` / `withPasswordGate*` / `gateDocument*`) on those paths
- Fails on `Boolean(user)` / `!!user`, `passwordProtection.hash` reads, ungated public surfaces, `showHiddenFields: true`, `createShareLink` without `isPrivilegedUnlockUser` (`C-MINT-AUTH`) and internal-context reads on public routes without the privileged guard (`C-INTERNAL-CONTEXT-PUBLIC`)

The doctor is a **heuristic aid, not proof**: it reads source text, ignores comments and imports, checks each call site separately, and resolves `const` slug aliases. A clean run is not a guarantee.

WARNs cover residual risks (media URLs, secret compromise, REST without `credentials: 'include'`).

## Non-goals

This plugin does **not**:

- Encrypt **all** document fields by default (it gates reads; most fields can still exist as plaintext in the DB). Optional at-rest encryption is available via [`encryptFields`](/recipes/encrypt-fields) for listed top-level string fields only
- Replace Payload authentication, roles, or collection access control
- Protect the admin UI by itself beyond whitelist rules (versions and drafts are gated, see above)
- Provide multi-factor, SSO, or password-reset flows
- Survive a leaked HMAC secret (rotate secret and treat outstanding unlock cookies as invalid)
- Automatically apply the gate to every Local API call (callers must use a [gated loader](/guide/doctor))
- Stop an operator who deliberately loads docs with `overrideAccess: true` or the internal context and returns them to the public without gating. Cross-collection population is gated by `afterRead`, but custom endpoints and hooks that bypass access are the host's responsibility
- Gate media or file URLs: uploads served from a public bucket or `/media` route are not covered

## Controls

### Hashing (no plaintext at rest)

Passwords are hashed before storage (versioned scrypt scheme). The stored value is never the plaintext password. Clearing or changing the password updates storage through the server-side write path that hashes or clears the secret.

### Signed unlock tokens (not the password)

A successful unlock issues an HMAC-SHA256 **signed** capability token. Claims include `collection`, `id`, `version`, `exp` and a purpose `typ`. The cookie stores that token, never the plaintext password. The cookie is named `payload-pp.<collection>.<canonicalId>`.

Tokens are domain-separated: unlock cookies are `typ: 'unlock'` and share tokens are `typ: 'share'`. A share token cannot be used as an unlock cookie (and an unlock cookie cannot redeem a share link). Signatures must be canonical base64url, so malleable spellings of a valid signature are rejected. Token lifetimes (`tokenExpiration`, `createUnlockToken`, `createShareLink`) are capped at 30 days.

Share links are signed with `payload.secret` (not `config.secret`). Redeeming a link sets an unlock cookie that expires exactly when the link does.

### Version invalidation

Each password set or clear bumps a monotonic `version` on the document. The version is server-controlled and cannot be written by clients. Tokens bind that version. After a password change, prior unlock cookies fail verification.

### Field access on hash

The stored hash field uses access that denies public reads (`access.read` returns false). Clients must not receive the hash through normal document responses.

### Rate limit

Unlock attempts are rate-limited per document key (default window: 60s, max 5 attempts). Excess attempts fail closed with `429` and a `Retry-After` header; see the DoS trade-off above.

### CSRF / origin

Unlock and lock handlers compare the request `Origin` (normalised, trailing slash ignored) against `trustedOrigins`; when `Origin` is absent, a `Referer` whose origin is trusted is accepted, and with neither header the request is refused. The list is **required in every environment**: an empty `trustedOrigins` fails closed in every environment (unlock and lock answer 403, regardless of `NODE_ENV`; init also logs a warning and throws in production), and so does a foreign Origin. Configure explicit origins for browser unlock.

Share redeem is a `GET` capability link opened by navigation, so it does **not** check `Origin`: the signed token is the credential, and the worst a cross-site request can do is plant the visitor's own authorised cookie.

### Whitelist rules

Default whitelist is **not** `Boolean(user)`. It allows:

- `canUpdate === true`, or `admin` / `super-admin` role(s)
- Payload admin-panel users shaped as `{ id, collection: 'users', ... }`

A bare `{ id }` (or public auth on another collection like `customers`) is **not** whitelisted. If your public site also logs into `users`, pass a stricter `whitelistUsers`. A custom `whitelistUsers` replaces the default; wrap it with `createWhitelistUsers` so admins stay covered (an uncovered admin sees locked stubs in the admin panel and cannot disable protection).

### Local API guidance

Payload Local API defaults to `overrideAccess: true` and skips collection/field access, but the plugin's afterRead gate still runs: a call with no `user` gets the locked stub. A call made with a privileged `user` or the internal context gets the full document, so never hand such a result to a visitor without gating it (the gated loaders do this).

Required practice:

1. Do not treat Local API results as public-safe.
2. Prefer the find helpers (`findPasswordGated*` / `withPasswordGate*`): they load with the internal context so you can filter on any field, then gate each result, decrypt `encryptFields` for unlocked readers and apply the configured whitelist. If you load a doc yourself, run `getPasswordGatedDoc` with the request cookies (and optional user, `payload`).
3. Prefer `overrideAccess: false` when the call is meant to respect public access semantics.
4. Do not invent an auto-bypass for “server” or “Local API” contexts.

## Operational notes

- Keep `secret` strong and private. It signs unlock cookies.
- Always pass `trustedOrigins`; with an empty list unlock and lock are refused.
- Plugin-injected unlock/lock endpoints set `Set-Cookie` (HttpOnly; Secure in production) and never return the token, hash, or document body in JSON.
- Prefer HTTPS in production hosts.
- After rotating `secret`, expect existing unlock cookies to fail until visitors unlock again.
- Local API visitor paths must still use a gated loader (doctor enforces this).
- Prefer `createRedisRateLimiter` when running more than one instance.
- Public Next/RSC paths should use `findPasswordGatedByID` / `withPasswordGateByID`.
