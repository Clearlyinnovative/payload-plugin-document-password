# Second-pass review: `@clearlyinnovative/payload-plugin-document-password` 0.1.0

**Date:** 2026-12-15
**How I reviewed it:** I acted as a brand-new user and used only the docs site (http://localhost:5173, all 28 pages: Home, Guide ×7, Recipes ×4, Security ×2, API ×12, Changelog, Migration). I did not open the plugin source, tests, README or dev sandbox.
**Test app:** I scaffolded a fresh Payload app with `create-payload-app -t blank --db sqlite`, which gave Payload **3.96.0**, Next **16.4.6**, React 19.2.9, TypeScript 5.7.3 on Node 22.19. It ran on port 3100 with `trustedOrigins: ['http://localhost:3100']`.
**Install fallback used:** the package is **not on npm** (`npm view` → 404), and `github:clearlyinnovative/payload-plugin-document-password` is **not reachable** ("Repository not found"). So I used the allowed fallback: `npm pack` in the repo, then installed the tarball. I opened no file in the repo.

Test data: two `users` (an admin) and `customers` (a public auth collection) accounts, `pages` (opted in), `posts` (with relationships to pages), and `pressReleases` (drafts, opted in). All credentials were generated locally and have since been deleted.

---

## TL;DR

The basic happy path works. That covers admin lock, stub on REST, unlock → HttpOnly HMAC cookie → full doc, password-change invalidation, Origin checks on unlock, Secure in production, share mint/redeem/expiry, and the Next.js page.

But **the main security promise, "Reading locked document body without a correct password", is broken for anonymous visitors in a default install.** Any visitor can read locked content through `?select[...]` or `?populate[...]`. When `encryptFields` is on, they get the *decrypted* plaintext. The documented `where` oracle mitigation and the documented rate-limit design also don't match what the plugin does. On top of that, the docs' own copy-paste code fails `next build`.

| Severity | Count |
|---|---|
| Critical | 2 |
| High | 6 |
| Medium | 8 |
| Low | 9 |

---

## 1. What works (verified)

Requests ran against `http://localhost:3100`. Doc 2 is locked; doc 1 is public.

| Feature | Evidence |
|---|---|
| Admin panel lock | The Document password panel appears after `generate:importmap`. Enable → password + confirm → Apply → Save gives toast "Updated successfully". The DB then has `password_protection_hash = scrypt-v1$X73h…` and `version=1`. A mismatched confirm shows "Password confirmation does not match." |
| List badge | The "Password Protection > Enabled" column shows **Protected** for locked rows. (It is hidden by default; see doc gaps.) |
| REST stub | `GET /api/pages/2` → `200 {"id":2,"passwordProtected":true}`. In list results, locked items are stubbed and public items come back whole. |
| Whitelist | An admin JWT (`users`) gets the full doc. A `customers` JWT gets the stub. An `alg:none` forged JWT gets the stub. |
| Unlock | `POST /api/pages/2/unlock` with `Origin: http://localhost:3100` → `200 {"ok":true}` and `Set-Cookie: payload-pp.pages.2=<b64 claims>.<hmac>; Max-Age=7200; Path=/; HttpOnly; SameSite=Lax`. The claims are `{"collection":"pages","id":"2","version":1,"exp":…}`, with no password in them. |
| Unlock Origin/CSRF | Requests with no Origin, `http://evil.test`, `http://localhost:3100.evil.test`, `null`, an evil Origin plus a good Referer, a spoofed Host, or a Referer of `http://evil.test/http://localhost:3100/` all get `403 Forbidden origin`. A trusted Referer only, a trailing slash, or an upper-case origin are accepted, which is reasonable normalisation. |
| Cookie tamper | A changed signature, a forged `exp` reusing the old signature, a missing signature, or the cookie under another doc's name all return the stub. |
| Password change | Changing the password bumps `version` 1→2. The old cookie then returns the stub, the old password gives `401 Invalid password`, and the new one gives `200`. Editing only the title does **not** bump the version. |
| Hash not exposed | `where[passwordProtection.hash]…` → `QueryError: path cannot be queried`. GraphQL `hash` → null. |
| GraphQL gating of nullable fields | `{ Page(id:2){ body embargoNotes } }` → nulls. |
| Relations (default select) | `GET /api/posts?depth=1` stubs related locked pages. |
| Rate limit (basic) | 5 wrong attempts then `429 {"error":"Too many unlock attempts"}`. A successful unlock doesn't consume the budget. Cross-origin (403) attempts don't consume it either. |
| Redis limiter | Keys are created with INCR and PEXPIRE (e.g. `payload-pp:rl:…:pages:4 = 7 pttl=59765`), and it returns 429 after 5 attempts. |
| `encryptFields` at rest | Docs saved while locked store `enc-v1$…` in `body` and `embargo_notes`. Whitelisted and unlocked reads decrypt them. `where[body][like]=ENC-BODY` → 0 hits, so for encrypted fields the oracle is closed. |
| Share links | Minting through the docs recipe endpoint works. Redeem gives `200` and Set-Cookie. A tampered token, another id (`/pages/3/…`), an id variant (`/pages/02/…`), an expired token (2 s TTL), or a token after a password change all give `401 Share link invalid`. `ttlSeconds` ≤ 0 and an empty secret throw. |
| Next.js end-to-end page (docs sample) | As anon: "Locked" plus UnlockForm, and `SECRET-BODY` is not in the HTML or RSC payload. A wrong password shows "Invalid password". The right password triggers `router.refresh()` and the page shows the full content. `document.cookie` is `""` (HttpOnly). Logged-in admins see content directly; customers see "Locked". |
| Lock endpoint | `POST /:id/lock` → `200 {"ok":true,"locked":true}` and `Max-Age=0`, which clears the cookie. |
| Production mode | `next start`: unlock and lock cookies get `; Secure`, and no Origin → 403. Plugin init with no or empty `trustedOrigins` and `NODE_ENV=production` throws "trustedOrigins is required in production". |
| Doctor | It catches a raw `payload.findByID` on a public route, `payload.db.findOne`, a literal `Boolean(user)`, and `showHiddenFields: true` (each gives FAIL and exit ≠ 0). It warns on public `access.read`, versions/drafts, media and secret. |
| Drafts | `GET /api/pressReleases/1?draft=true` → stub. `/versions` → 403 by Payload default. |

---

## 2. Bugs and security issues (ranked)

### CRITICAL-1 — Anonymous `select` / `populate` returns locked content
The Security page says: *"Select bypass: on read, beforeOperation always includes passwordProtection when select is present so the afterRead gate can run."* That doesn't happen on Payload 3.96.

```bash
curl -g 'http://localhost:3100/api/pages/2?select[body]=true&select[title]=true'
# {"id":2,"title":"Secret title","body":"SECRET-BODY-XYZ"}
curl -g 'http://localhost:3100/api/pages?select[body]=true'
# {"docs":[{"id":4,"body":"zulu-secret"},{"id":3,"body":"alpha-secret"},{"id":2,"body":"SECRET-BODY-XYZ"},…]}
curl -g 'http://localhost:3100/api/posts/1?depth=1&populate[pages][body]=true'
# {"id":1,…,"page":{"id":2,"body":"SECRET-BODY-XYZ"},"pagesMany":[{"id":2,"body":"SECRET-BODY-XYZ"},{"id":3,"body":"alpha-secret"},…]}
```
- The gate only works when the caller *also* selects `passwordProtection`. `select[passwordProtection]=true&select[body]=true` → stub. So the gate decides based on fields the caller chose, which is the root cause.
- The same happens in `NODE_ENV=production` (`next start`), and on the drafts collection (`/api/pressReleases?select[body]=true` → body).
- **Fix direction:** run the gate's lock check against a server-side lookup of `passwordProtection` (or force it into `select` and `populate` in `beforeOperation` and also in the relationship-population path). Add e2e tests for `select`, `populate`, and GraphQL with Payload ≥3.9x.

### CRITICAL-2 — With `encryptFields`, the select bypass returns *decrypted* plaintext
```bash
# encryptFields: ['body','embargoNotes'], doc 6 locked, DB holds enc-v1$TmUE4A…
curl -g 'http://localhost:3100/api/pages/6?select[body]=true'
# {"id":6,"body":"ENC-BODY-123"}
```
So when protection can't be seen, decryption runs anyway. Decryption should happen only *after* a positive unlock or whitelist decision. "Not locked" (because the flag wasn't selected) must not count as permission.

### HIGH-1 — The `where` oracle is not stripped (docs say it is)
The docs say: *"where predicates on content fields … are stripped"* for anonymous reads. Here they aren't stripped:
```bash
curl -g '…/api/pages?where[body][like]=SECRET-BODY-X'   # → [{"id":2,"passwordProtected":true}]
curl -g '…/api/pages?where[body][like]=SECRET-BODY-Q'   # → []
curl -g '…/api/pages?where[views][equals]=42'           # → [{"id":2,…}]   (43 → [])
curl -g '…/api/pages/count?where[body][like]=SECRET'    # → {"totalDocs":3}
# GraphQL too:
{ Pages(where:{ body:{ like:"SECRET-BODY" } }) { totalDocs docs { id } } }   # → totalDocs 1
{ countPages(where:{ views:{ equals:42 } }) { totalDocs } }                   # → 1
```
- If the predicate were stripped, public doc 1 would show up in every result. It never does.
- This lets anyone recover any non-encrypted field character by character.
- `sort=body` / `sort=-body` also leaks ordering (`[2,3,4]` vs `[4,3,2]`). Sort isn't mentioned in the docs at all.

### HIGH-2 — The rate limiter keys on the client IP taken from `X-Forwarded-For` (docs say it's ignored), so it's bypassable
The docs say: *"buckets are document-scoped (collection:id) only — X-Forwarded-For / X-Real-IP are not used (spoofable)."* The Redis keys show otherwise:
```
payload-pp:rl:::1:pages:4
payload-pp:rl:5.5.5.1:pages:4
payload-pp:rl:5.5.5.2:pages:4
```
```bash
# doc 004 already rate-limited (429); rotate XFF:
for i in $(seq 10); do curl -s -o /dev/null -w "%{http_code} " -X POST …/api/pages/004/unlock \
  -H 'Origin: http://localhost:3100' -H "X-Forwarded-For: 10.0.0.$i" -H 'Content-Type: application/json' -d '{"password":"nope"}'; done
# 401 401 401 401 401 401 401 401 401 401   ← never 429
```
This allows unlimited brute force from a single machine. It happens with both the memory and Redis limiters. (`X-Real-IP` is ignored.)

### HIGH-3 — The rate-limit bucket uses the raw URL id, so id variants get fresh buckets
```bash
# doc 4 is rate-limited (429). Same doc, different spelling:
POST /api/pages/04/unlock   → 200 {"ok":true}   (correct password)
POST /api/pages/4.0/unlock  → 200
POST /api/pages/4%20/unlock → 200
POST /api/pages/0004/unlock → 401 ×5 then 429 (its own bucket)
```
The cookie minted for `0003` is named `payload-pp.pages.0003` with claim id `"0003"`, so it doesn't unlock `/api/pages/3`. But 200 vs 401 is a password oracle, so the attacker learns the password through unlimited padded ids and then uses it on the real id. **Fix:** normalise the id by loading the doc and using `String(doc.id)` for the bucket key and the cookie, and drop the IP from the key or make it opt-in behind a trusted-proxy setting.

### HIGH-4 — The docs' copy-paste code fails `next build`, so production builds break
On a fresh Payload 3.96 app, `tsc` and `next build` fail with:
```
src/payload.config.ts: error TS2322: Type '(incomingConfig: MinimalConfig) => MinimalConfig' is not assignable to type 'Plugin'.
  … Types of property 'endpoints' are incompatible. Type 'false | Omit<Endpoint,"root">[] | undefined' is not assignable to type 'unknown[] | undefined'.
src/app/(frontend)/pages/[id]/page.tsx: error TS2322: Type 'BasePayload' is not assignable to type 'PasswordGatedPayload'.
  … Types of property 'collection' are incompatible. Type 'string' is not assignable to type '"users" | "customers" | … '.
```
- This hits the Install "Minimal config", Configuration, Next.js, API→Next and API→Plugin samples, and also `findPasswordGatedByID` from the core entry.
- `next build` stops at "Failed to type check." I had to set `typescript.ignoreBuildErrors` to continue.
- **Fix:** type the plugin as `Plugin` from `payload` (accept `Config`), and loosen `PasswordGatedPayload` (e.g. `Pick<Payload, 'find' | 'findByID'>` or a generic that takes `CollectionSlug`).

### HIGH-5 — The docs' share-mint recipe lets *any* authenticated user mint links (a `Boolean(user)` bypass)
The recipe's guard is `if (!req.user) return 401`. A `customers` (public sign-up) account can therefore mint a working link:
```bash
curl -X POST …/api/pages/2/share/mint -H "Authorization: JWT <customer token>"
# {"url":"https://your.app/api/pages/2/share/redeem?token=eyJ…","expiresInSeconds":1800}
```
That is exactly the `Boolean(user)` bypass the Security page warns about. The doctor passes this file (only WARNs about `showHiddenFields`/`overrideAccess`). **Fix:** use `isPrivilegedUnlockUser(req.user)` (or `req.user.collection === 'users'` plus a role check) in the recipe, and make the doctor treat `!req.user` / `if (req.user)` guards near `createShareLink` as `C-BOOL-USER`.

### HIGH-6 — With the documented custom `whitelistUsers`, saving from the admin panel silently unlocks the doc
- The Configuration page's example (`roles?.includes('editor')`) *replaces* the default whitelist.
- Payload admins without that role then see locked docs as **blank forms** in the edit view.
- If the editor types a title and clicks Save, the doc is **unlocked publicly and `version` is reset to 0**:
```
before: 3|AAA-locked|alpha-secret|enabled=1|version=1|scrypt-v1$R8…
after save from admin: 3|edited-title|alpha-secret|enabled=0|version=0|scrypt-v1$R8…
GET /api/pages/3 (anon) → {"id":3,"title":"edited-title","body":"alpha-secret",…,"passwordProtection":{"enabled":false,"version":0}}
```
**Fix:** admin and Local API reads made by the admin UI should bypass the gate. Don't let a write lower `enabled` or `version` unless the password UI changed explicitly. The docs should show `createWhitelistUsers(...)` (which ORs with the default) instead of a replacing predicate.

### MEDIUM-1 — Lock endpoint has no Origin check (the changelog says "lock checks Origin")
`POST /api/pages/2/lock` with `Origin: http://evil.test` or no Origin → `200` and the clear cookie. This happens in dev and in production. The impact is low (logout-CSRF: it forces visitors to re-enter the password), but the changelog claim is wrong.

### MEDIUM-2 — `passwordProtection.version` and `.hash` are client-writable (version isn't "monotonic")
```bash
PATCH /api/pages/2 {"passwordProtection":{"version":1}}   # (admin) → version 1
# old v1 cookie works again → full doc
PATCH /api/pages/2 {"passwordProtection":{"version":2}}   # old share token (v2) redeems again → {"ok":true}
PATCH /api/pages/2 {"passwordProtection":{"hash":"plaintext-oops"}}  # DB: hash = 'plaintext-oops'
```
- This needs update access, but it breaks the "monotonic version" and "never plaintext" guarantees.
- After a rollback, the next password change reuses version numbers (v2→v3 again), so tokens from the earlier v3 come back to life.
- Payload "restore version" can trigger the same rollback.
- **Fix:** set `access.update: () => false` on `hash` and `version` (or strip them in `beforeChange`) and compute `version = max(stored, …) + 1` on the server.

### MEDIUM-3 — Saving after a failed Apply in the admin panel locks the doc with no password
- Tick "Password protect this document", enter mismatched passwords, then click Apply → the error shows.
- Clicking **Save** then still succeeds ("Updated successfully").
- DB: `enabled=1, version=0, hash=NULL`. The public page now shows "Locked" and **no password can unlock it**.
- Creating via REST with `{"passwordProtection":{"enabled":true}}` does the same thing.
- The fix is to validate `enabled ⇒ hash present` in `beforeChange`.

### MEDIUM-4 — GraphQL errors out on any locked doc that has required fields
`{ Pages { docs { id title } } }` → `500 "Cannot return null for non-nullable field Page.title"`, and `data.Pages = null`. So **one locked doc breaks the whole list for public docs too**. `passwordProtected` is also missing from the GraphQL schema, so GraphQL clients can't tell a lock apart from an error. The changelog's "Locked stubs redact top-level strings to ''" doesn't apply: REST stubs are just `{id, passwordProtected}`.

### MEDIUM-5 — Redis outage: requests hang 35–63 s then return 500 (the changelog says "command timeout (fail closed)")
I hit this by accident when `REDIS_URL` didn't resolve. Each unlock hung until ioredis gave up (`MaxRetriesPerRequestError`), then returned `500 {"errors":[{"message":"Something went wrong."}]}`. The server log shows `POST …/unlock 500 in 63s`, and the next request is `500 in 34.5s`. It doesn't unlock, but it ties up workers and doesn't return the documented 429-style error. The plugin's own command timeout doesn't seem to kick in.

### MEDIUM-6 — Doctor misses common leak patterns (false sense of safety)
These leaking public `page.tsx` files all produced **0 FAIL**:
| Pattern | Result |
|---|---|
| `const SLUG = 'pages'; payload.findByID({ collection: SLUG, … })` | 0 FAIL |
| Raw `findByID` plus a comment `// uses findPasswordGatedByID` | 0 FAIL (PASS C-HELPER) |
| Helper imported but unused, raw `findByID` used | 0 FAIL |
| `findByID({ …, context: { [DOCUMENT_PASSWORD_INTERNAL_CONTEXT]: true } })` on a public route | 0 FAIL |
| `!!user ? payload.findByID(...) : findPasswordGatedByID(...)` | 0 FAIL (only literal `Boolean(user)` is caught) |

The Doctor page says it *"Fails if any path returns content without a gated loader"*. It is a text heuristic, and the docs should say so.

### MEDIUM-7 — A typo in `collections` is silently ignored
`documentPasswordPlugin({ collections: ['nope'], … })` initialises fine and protects nothing. A typo or later rename of a slug fails *open* with no warning. It should throw (or at least warn) for unknown slugs.

### MEDIUM-8 — Empty `trustedOrigins` outside production turns the CSRF check off entirely
With `trustedOrigins: []` in dev, unlock with `Origin: http://evil.test` or no Origin → `200 {"ok":true}`. Staging environments often don't run with `NODE_ENV=production`, and they would have no CSRF protection. The docs only say it "fails closed in production". This should be stated plainly, or it should fail closed everywhere unless there's an explicit `allowAnyOrigin` setting.

### LOW
1. **Availability vs brute force:** if HIGH-2/3 are fixed by making buckets fully document-scoped, as documented, then one attacker sending 5 wrong attempts per 60 s can stop *every* visitor from unlocking that document. Today the IP in the key softens this. Whichever design you keep, the docs should state the trade-off.
2. **No `Retry-After` on 429**, even though `retryAfterMs` exists in `RateLimitCheckResult`.
3. **No `Cache-Control: private` / `Vary: Cookie` on gated responses.** A CDN caching `/api/pages/:id` could serve an unlocked body to everyone. This needs a docs note or a header.
4. **Share and unlock tokens are interchangeable** (same format and key): a share token works as the cookie value, and an unlock cookie redeems as a share token. There's no domain separation (e.g. a `typ` claim).
5. **Share redeem cookie `Max-Age=7200`** even when the token has 30 min left. The changelog says "Max-Age uses remaining token TTL". It isn't exploitable because the server checks `exp`, but the claim is wrong.
6. **`createShareLink` accepts `ttlSeconds: 1e12`** (exp ≈ year 317 000). There's no upper bound.
7. **`formatClearUnlockSetCookieHeader(name)` as documented crashes:** `TypeError: Cannot read properties of undefined (reading 'secure')`. It needs a second options argument that the docs don't mention.
8. **Admin panel a11y:** the New/Confirm password inputs have no accessible name (`textbox [type=password]` with no label link).
9. **Lock-state oracle on unlock:** a public doc → `400 "Password protection unavailable"`; a missing doc → `401 "Invalid password"`. This is minor, because `enabled` is public anyway. The docs' Next page sample also returns **500** for an unknown id (it should call `notFound()`).

### Packaging (Low)
- The tarball is **3.3 MB / 12 MB unpacked / 356 files**. It ships `docs/.vitepress/cache/deps/*` (cytoscape maps ~1.9 MB), `docs/.vitepress/dist`, and `dist/dev/tsconfig.tsbuildinfo` (518 KB, a build artefact of the dev sandbox).
- There is **no LICENSE file**, although it claims MIT.
- `payload` is marked as an *optional* peer dependency.

---

## 3. Documentation gaps, errors, broken links

**Errors / contradictions**
- Install: the package isn't on npm, and the `github:` fallback repo isn't public. Neither documented install command works for a new user today.
- Security page: the select-bypass, where-stripping and rate-limit-key statements are all contradicted by behaviour (CRITICAL-1, HIGH-1, HIGH-2).
- Changelog: "lock checks Origin", "stubs redact top-level strings to ''", "share redeem Max-Age uses remaining token TTL" and "Redis limiter command timeout (fail closed)" don't match what I observed.
- Install vs API→Plugin: "Unlock fails closed in production if that list is empty" vs "throws on init". It actually throws on init, so the unlock-time wording is moot.
- API index says "Internal `assert*` helpers are not part of the supported public API", but API→Endpoints lists `assertSameOrigin` as an export.
- Home page says "152 Automated tests". That can't be checked from the docs, and it's stale-prone.
- API→Types: "See JSDoc on each type in src/". `src/` isn't in the package, so consumers only have `.d.ts`.
- API→Crypto: `formatClearUnlockSetCookieHeader(name)` signature is wrong (Low-7).

**Code-sample problems (from typechecking every ts/tsx block)**
| Sample | Problem |
|---|---|
| Install "Minimal config", Configuration "production-shaped" | `Plugin` type error (HIGH-4). Configuration sample also uses `buildConfig` without importing it. |
| Guide Next.js page, API→Next, Guide "Prefer gated loaders" | `BasePayload` not assignable to `PasswordGatedPayload`. "Prefer gated loaders" also declares `const gated` twice in one block (TS2451). |
| Configuration whitelist, encryptFields recipe, share-links "Enable" | Fragments with no import (fine as fragments, but `({ user })` is implicit-any under `strict`). |
| Share-links mint recipe | Typechecks, but has the `!req.user` authorization hole (HIGH-5) and uses `showHiddenFields: true`, which the Doctor/Security pages say to avoid. |
| Redis recipe, share verify, unlock fetch, UnlockClient | OK |

**Gaps (things a new user needs but can't find)**
- **How to lock a document programmatically.** `passwordProtection: { enabled: true, password: '…' }` on create/update works, but isn't documented (only the admin UI and `applyPasswordWrite`).
- **`encryptFields` only applies on the next save.** Docs that were already locked stay plaintext in the DB until re-saved. Turning protection off leaves ciphertext in the DB. Both need a migration note.
- **List badge** is hidden by default in Payload's list view when the collection has several fields. Users must enable the "Password Protection > Enabled" column.
- **GraphQL behaviour** (required fields, no `passwordProtected` field) isn't documented.
- **Share redeem** puts the token in a query string, so Referer/log leakage advice is missing. The "frontend redeem route" is only described as being in `dev/` and isn't shown.
- **Whitelist:** explain that a replacing `whitelistUsers` affects the admin panel itself, and recommend `createWhitelistUsers`.
- **Trusted proxy / IP** handling for rate limiting isn't covered at all.
- **CDN/caching guidance** for gated REST responses is missing.
- The Next.js sample should handle not-found and pass `overrideAccess`/draft hints explicitly.
- **Links:** all internal links resolved (28 pages, client-routed). The only "broken" references are to repo files a package consumer can't see: `dev/README.md`, `src/`, `npm run validate`, `npm run doctor` (Local development page, share-links recipe, Types page).

---

## 4. Not tested / limits
- **npm / GitHub install:** neither is available, so I used the `npm pack` tarball (allowed fallback).
- **Real multi-instance Redis sharing:** I checked key layout, TTL and 429 on one Next process, not two processes behind a load balancer.
- **Real HTTPS / cross-subdomain cookie `Domain`:** I only checked the `buildUnlockCookieOptions({domain})` output (`Domain=.example.com`).
- **Serverless / edge runtimes:** not tested.
- **Payload versions other than 3.96.0:** the select/where/type issues may depend on the version. The docs say "Payload 3" without pinning a version, so any current 3.x install is in scope.
- **`useDocumentUnlock` / `createDocumentUnlockController` / `PasswordProtectionAdmin` / `PasswordLockBadge` standalone:** only used indirectly through `UnlockForm` and the default admin Field.
- **Migration from 0.0.2:** I had no 0.0.2 data to migrate.
- **Production build without `ignoreBuildErrors`:** impossible (HIGH-4). All production checks ran on a build with TS errors ignored.

## Cleanup
I stopped every process I started: the Next dev and prod servers on :3100, `redis-server` on :6391, and a local doc-capture helper on :8799. I deleted the test app, the SQLite DB, the tarball, the credentials and token files, the extracted samples and the logs. Only this report remains.
