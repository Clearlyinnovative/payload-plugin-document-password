# Independent docs and security review: `@clearlyinnovative/payload-plugin-document-password` 0.1.1

Method: read the allowed docs as a new adopter, then installed the `npm pack` tarball into a fresh `create-payload-app` blank app. The app used Payload 3.96.0, Next 16.4.6 and SQLite. It followed the install, config and recipe docs literally (protected `pages` collection with `versions.drafts`, `encryptFields: ['body']`, share links via the documented mint and redeem recipe, the docs' Next.js page and `UnlockClient`). I attacked it over REST, GraphQL and the admin UI on port 3218, in both `next dev` and `next build` plus `next start`. I did not read `src/`, `tests/`, `dev/`, `fixtures/`, repo `dist/` or any notes. I only read the installed package under `node_modules`, as a consumer can.

Limitations:
- Redis was tested only with a fake `RedisLike` object, not a real Redis server.
- The previous review file (`document-password-review.md`) could not be opened: the permission system denied the read. The previous-findings table at the end is therefore built from the finding IDs cited in `CHANGELOG.md` (an allowed doc), not from the old review's text. See that section.

## Summary

| Severity | Count |
| --- | --- |
| Critical | 0 |
| High | 2 |
| Medium | 4 |
| Low | 7 |
| Doc-only | 5 |

No path was found that returns locked content, the hash or decrypted fields to someone without a valid unlock cookie or whitelisted user. The plugin fails closed everywhere I probed. The two High findings are functional breaks in documented, mainstream setups: Payload `versions`, and the Next.js page recipe combined with `encryptFields`. Neither leaks data.

Previous findings (IDs taken from the changelog): 24 FIXED, 1 NOT FIXED, 1 COULD NOT TEST. Details at the end.

---

## Findings

### H-1 (High): With `versions` enabled, every version read returns 500, and the admin Versions tab is a 404
- Docs: `security/index.md` and `api/helpers.md` (read-path guarantees "find, findByID, count, findDistinct and the versions operations"), `changelog.md` (HIGH-1 covers versions). The same security page lists "Protect drafts, versions" as a non-goal, which contradicts it (see D-2).
- Repro: `collections.pages` has `versions: { drafts: true }`, `access.readVersions: () => true`, and one locked page.
  - `curl -i localhost:3218/api/pages/versions` returns 500 `{"errors":[{"message":"Something went wrong."}]}`.
  - `curl -i localhost:3218/api/pages/versions/1` returns 500 for an anonymous caller, for a non-whitelisted customer and for the admin.
  - Admin with `Authorization: JWT <admin>` also gets 500 on `/api/pages/versions`.
  - GraphQL `{ versionsPages { docs { id } } }` returns a 500 TypeError.
  - Browser: `/admin/collections/pages/1/versions` renders "Not Found" with HTTP 404, although the edit view shows "Versions 6".
  - The server log shows `TypeError: doc.id is required` at `gateDocumentAfterRead`, called via `gateDocumentTree`, `afterReadGateHook` and `findVersions`.
  - `GET /api/pages/versions?where[version.title][equals]=x`, as anonymous or customer, returns 400 `QueryError: The following paths cannot be queried: passwordProtection`.
- Expected: versions are readable by whitelisted users, and non-whitelisted readers get a stub or a clean 403. Observed: a hard failure for every caller, including admins, in a mainstream config. It is fail-closed, so there is no leak.
- Confirmed in `next build` plus `next start` (anonymous and admin both 500).
- Fix: the afterRead hook must handle version documents, which have `parent` and `version` rather than `id`, and the query rewrite must prefix `version.` for the versions operations. Until then, document "versions/drafts: unsupported or broken" prominently on install, the security page and the changelog.

### H-2 (High): The documented Next.js page plus `encryptFields` renders ciphertext to unlocked visitors
- Docs: `guide/nextjs.md` ("End-to-end public page (copy this)"), `recipes/encrypt-fields.md` ("Unlocked / whitelisted reads decrypt"), `api/helpers.md` and `api/next.md`.
- Repro: use the docs' `app/pages/[id]/page.tsx` verbatim with `encryptFields: ['body']`. Unlock page 1 with `POST /api/pages/1/unlock` and the cookie jar, then `curl -H "Cookie: payload-pp.pages.1=<token>" localhost:3218/pages/1`.
- Observed: `<article><h1>Locked One</h1><p>enc-v1$wWGS2MpEN8YwjhQL$l6Q4VT...</p></article>`. The same request over REST, `GET /api/pages/1` with the cookie, returns the plaintext body. It also reproduces under `next start`.
- Cause: the `withPasswordGateByID`, `findPasswordGatedByID` and `getPasswordGatedDoc` helpers load with the internal context (which skips the collection afterRead hook, including decryption) and take no `encryptFields` argument (checked in the shipped `.d.ts`).
- Fix: have the helpers read the plugin's resolved options, or accept `encryptFields`. Failing that, add a bold warning in `encrypt-fields.md` and `nextjs.md`, and add an e2e test of this exact combination.

### M-1 (Medium): A failing Redis limiter answers 429, not the documented 503
- Docs: `changelog.md` ("unlock answers 503 (never 500) when the limiter backend fails", MEDIUM-5), `recipes/redis.md` ("unlock answers 503... Alert on 503s"), `api/rate-limit.md`, `api/endpoints.md`, `security/index.md`, `guide/unlock-flow.md`.
- Repro, version A (config): configure `createRedisRateLimiter({ redis: { incr: async () => { throw new Error('ECONN') }, pexpire: async () => 1, pttl: async () => 1, del: async () => 1 }, windowMs: 5000, maxAttempts: 3 })`. Then `POST /api/pages/1/unlock` with a valid Origin returns **429** `{"ok":false,"error":"Too many unlock attempts"}` with `Retry-After: 5`.
- Repro, version B (direct): with a RedisLike whose `incr` never resolves and `commandTimeoutMs: 200`, `check()` returns `{allowed:false, retryAfterMs:60000}` instead of throwing. When `incr` throws, it returns `{allowed:false, retryAfterMs:1000}`.
- Effect: it is still fail-closed, but outages are indistinguishable from brute-force blocking. Operators who alert on 503, as the docs instruct, never see them, and users get a misleading message and a `Retry-After` equal to the window.
- Fix: make the limiter surface the backend failure (throw or a tagged result) so the endpoint returns 503, or correct every doc page to say 429.

### M-2 (Medium): Any user with collection `update` access can clear or replace a locked document's password and read it back
- Docs: `security/index.md` threat model ("Document editors are trusted to set passwords; random authenticated site users are not"), `api/fields.md` and `guide/configuration.md` (whitelist semantics).
- Repro: `pages` uses Payload's default update access, which is any authenticated user. A logged-in `customers` user (not whitelisted) sends `PATCH /api/pages/3 {"passwordProtection":{"password":""}}`. The response is 200 and contains the full unlocked document (body, secretNote). Protection is now disabled and the version is bumped. The same user's `{"enabled":false}` alone is correctly ignored, and `{"title":"..."}` on a locked doc also succeeds (response is a stub).
- Expected per the docs' threat model: random authenticated users cannot weaken protection. Only `enabled:false` alone is whitelist-gated. `password:''` and `password:'x'` bypass the whitelist.
- Fix: require `isPrivilegedUnlockUser` or the whitelist for any `passwordProtection.password` write (set or clear), or document prominently that `access.update` must be locked down on protected collections, with a recipe.

### M-3 (Medium): Non-allowlisted `where` predicates are silently dropped, so legitimate public queries return wrong data
- Docs: `migration.md` item 4 mentions the silent loss. `security/index.md` and `api/helpers.md` describe it, but no page warns about the failure mode.
- Repro, anonymous: `GET /api/pages?where[title][equals]=Locked%20One` returns **all unlocked pages**, not the matching one. A realistic `where[slug][equals]=about` returns every public page. `GET /api/pages/count?where[title][equals]=NOPE` returns `totalDocs:1`. `GET /api/pages/count` with no filter returns 3 (locked docs included), so filtered and unfiltered counts are inconsistent.
- GraphQL behaves the same: `Pages(where:{secretNote:{equals:"NOPE"}}){totalDocs}` returns 1.
- This is not an oracle (the result is independent of the hidden data), but a site that looks up pages by slug over REST or GraphQL gets silently wrong results. The protected collection effectively cannot be filtered publicly.
- Fix: return 400 or 403 for disallowed predicates instead of dropping them. At minimum, add a "your slug lookup will break" callout on install and configuration, and offer an opt-in `publicFilterFields` allowlist.

### M-4 (Medium): The doctor FAILs the docs' own share-redeem route, and the mint endpoint is never shown being registered
- Docs: `recipes/share-links.md` (Frontend redeem route, Mint a link), `guide/doctor.md`.
- Repro: paste the Next route handler `app/pages/[id]/preview/route.ts` verbatim. `npx document-password-doctor .` reports `FAIL C-UNGATED-PATH`, `C-PUBLIC-SURFACE` and `C-COL-INSECURE` for it. The route returns only a redirect, no document. The doctor exits non-zero, so CI breaks on the recipe.
- Related gap: the mint recipe exports a `PayloadHandler` but never says how to expose it. I had to guess `endpoints: [{ path: '/:id/share/mint', method: 'post', handler }]` on the collection. It also needs `generate:types` before `doc.passwordProtection` type-checks.
- Fix: teach the doctor that redirect-only routes calling `/share/redeem` are not leaks, or add a documented suppression comment. Add the endpoint registration snippet to the recipe.

### L-1 (Low): Share redeem does not check Origin, but the recipe says it does
- Docs: `recipes/share-links.md` comment "The plugin checks Origin; this origin must be in trustedOrigins".
- Repro: `curl -i -H "Origin: http://evil.test" "localhost:3218/api/pages/1/share/redeem?token=<valid>"` returns 200 with Set-Cookie. A request with no Origin header also returns 200. The doc comment is untrue.
- Impact is low: the token is the credential, and a cross-site GET can only plant the visitor's own authorised cookie.
- Fix: correct the comment, or enforce Origin on redeem.

### L-2 (Low): Unlock accepts a trusted `Referer` when `Origin` is absent, contradicting "missing Origin = 403"
- Docs: `guide/configuration.md`, `guide/unlock-flow.md`, `api/endpoints.md` ("missing/foreign Origin answers 403"). `security/index.md` says "Origin/Referer".
- Repro: `curl -i -XPOST localhost:3218/api/pages/1/unlock -H 'Referer: http://localhost:3218/x' -H 'content-type: application/json' -d '{"password":"<pw>"}'` returns 200 and sets the cookie.
- Fix: align the docs ("Origin, falling back to Referer").
- A trailing-slash Origin (`http://localhost:3218/`) is also accepted, although the docs say "exact".

### L-3 (Low): `trustedOrigins` is "required" in the docs but optional in the type, with no init warning
- Docs: `guide/configuration.md`, `api/plugin.md` ("An empty list does not throw at init").
- Repro: the shipped `dist/types.d.ts` declares `trustedOrigins?: string[]`. `documentPasswordPlugin({collections:['pages']})` initialises without error, and unlock then 403s forever. A new adopter hits this after copying the README snippet and forgetting the field.
- Fix: make it required in the type, or `console.warn`/throw at init.

### L-4 (Low): TTL validation is looser than documented
- Docs: `guide/configuration.md` and `api/crypto.md` ("positive integer, at most 30 days").
- Repro: `documentPasswordPlugin({ tokenExpiration: 1.5 })` is accepted. The thrown message for oversize values says "positive number", not "integer". A mint endpoint passing `ttlSeconds` 0 or 99999999 surfaces as a raw 500 "Something went wrong." (host code, but the recipe has no input validation or try/catch).
- Fix: enforce `Number.isInteger` at init, and show validation in the recipe.

### L-5 (Low, code-read only, not confirmed over HTTP): The in-memory limiter never evicts keys
- Docs: `recipes/redis.md` and `api/rate-limit.md` (no mention).
- Evidence: the installed `dist/rateLimit/memory.js` only deletes a key on `reset()`. Expired keys are pruned only when the same key is checked again. Limiter keys derive from request ids, so a flood of distinct ids can grow the Map without bound. Whether random non-existent ids reach the limiter was not confirmed over HTTP.
- Fix: add a periodic sweep or an LRU cap.

### L-6 (Low): Anonymous responses that embed locked stubs through a non-protected collection carry no cache protection
- Docs: `guide/nextjs.md` and `security/index.md` ("every read of a protected collection responds no-store").
- Repro: `GET /api/posts?depth=1` as anonymous (posts is a non-protected collection that populates `pages`) has no `Cache-Control` and `Vary` has no `Cookie`. The response contains a locked stub. A CDN could cache that stub and serve it to unlocked visitors. With an unlock cookie the same URL does send `private, no-store`.
- Fix: set the headers on any response that touches a protected doc, or document that populating collections need their own no-store.

### L-7 (Low): Stubs fill non-string fields with empty strings
- Docs: `api/helpers.md` ("string fields set to ''").
- Observed: locked REST stubs return `"updatedAt":"","createdAt":"","_status":""`. A client that does `new Date(doc.updatedAt)` gets an Invalid Date, and typed clients expecting enums see `""`. In GraphQL the same stub yields `meta{code}` as null while text fields are `""`.
- Fix: omit these keys from stubs, or return null.

### D-1 (Doc-only): Links shipped in the tarball point at files that are not in the tarball
`README.md` and `MIGRATION.md` link to `dev/README.md`, `docs/guide/nextjs.md`, `docs/security/index.md` and a GitHub Pages site. The README itself admits the Pages copy "only exists once the repository and Pages are enabled". An adopter reading the README from `node_modules` or npm hits dead links, including the "end-to-end example" the README tells them to follow.

### D-2 (Doc-only): The security page contradicts itself on versions and drafts
Non-goals: "Protect drafts, versions, or admin UI by itself beyond whitelist rules". Read-path section: the restrictions "apply to... versions operations". Because of H-1, neither describes reality.

### D-3 (Doc-only): Helper argument docs are incomplete or misleading
- `api/helpers.md` and `api/next.md` omit that the gated loaders do not decrypt `encryptFields` (H-2).
- They say to "pass `user` for admin whitelist", but the d.ts shows the helpers default to `defaultWhitelistUsers`. A custom plugin `whitelistUsers` (for example the `editor` role in `configuration.md`) is not applied on the RSC path unless also passed to the helper. Only that part is unverified at runtime.
- `nextjs.md` item 6 says the loaders "pass the privileged user through", which does not say this.

### D-4 (Doc-only): Marketing and unverifiable claims
- `security/comparison.md`: "Control coverage chart" is a bar chart of seven 1s, titled "present = 1". It conveys nothing, and the claims about "typical old approaches" and `payload-plugin-password-protection@0.0.2` ("often plaintext", "often any logged-in user") were not tested (I did not run the old plugin).
- `README.md`: "Security highlights (vs old dead plugin)" is a self-comparison against an untested competitor.
- `docs/index.md`: "Built for real embargo work".
- None of these is wrong per se, but they are unverifiable and the security page itself says the doctor is "a heuristic aid, not proof".

### D-5 (Doc-only): Install and setup gaps
- No `payload generate:types` step, though several samples (`doc.passwordProtection`, `collection: 'pages'`) fail typecheck until types are regenerated. With types generated, the docs' samples typecheck cleanly.
- `recipes/redis.md` says `ioredis` "satisfies" `RedisLike`. I could not test that without installing it, and ioredis is not declared as an optional peer.
- The `/next` helpers' `.catch(() => notFound())` swallows every error (DB down, 500s) as a 404. This is stated only in "Unknown ids".

---

## Verified as working

Server-side attacks, all failing closed:
- **select, populate, depth:** `select[body]`, `select[secretNote]`, `select[meta]`, `populate[pages][body]` and `depth=2` on a locked doc return a stub with the selected fields as `""` (REST, with and without `where[id]`). Populated locked docs inside `posts` are stubs (REST depth 1 and 2, GraphQL).
- **where, sort, count oracles:** `where[body|secretNote|meta.code|title][...]`, `or` and `and` nesting, `passwordProtection.hash` (400 `QueryError` for admin too), `passwordProtection.version`, `sort=body`, `sort=-secretNote`, `sort=title`, count with filters, and GraphQL `Pages(where:...)`, `countPages` and `sort` are all independent of locked content. Matching and non-matching probes return identical results, for anonymous callers and for a logged-in non-whitelisted user.
- **Through relationships:** `posts?where[page.body]`, `where[page.title]`, `where[page.passwordProtection.hash]` and `sort=page.body` are dropped or ignored. GraphQL `page__body` is not even in the schema.
- **Drafts:** `?draft=true` on a locked doc returns a stub.
- **Unlock responses and brute force:**
  - Public, missing, non-numeric and wrong-password unlock all return an identical `401 {"ok":false,"error":"Invalid password"}`. Malformed bodies (`{}`, an array, `{"$ne":1}`, garbage) return the same 401.
  - A 6th attempt returns 429 with a correct `Retry-After` (59 falling to 52 s). Correct passwords are blocked during the window, which confirms the documented DoS trade-off. Bucket independence across documents also holds.
  - `X-Forwarded-For` and `X-Real-IP` do not bypass the limit. The id spellings `01`, `1.0`, `%31`, `1e0`, `+1`, `0x1`, `1%20` and `0001.000` all share the bucket for id 1 (all 429).
- **Origin and CSRF:** unlock and lock with no Origin, a foreign Origin or `Origin: null` return 403 `Forbidden origin`. GET, PUT and DELETE on the endpoints return 404. Lock clears the cookie (`Max-Age=0`).
- **Cookie and token confusion:**
  - An unlock cookie is scoped by name, and a copy renamed to another doc id fails. Tampered signature, payload (exp, id), missing signature, no dot and padded signature all yield a stub.
  - A share token as an unlock cookie is rejected. An unlock cookie used as a share token returns 401. A share token minted for page 1 redeemed on page 3 returns 401. Tampered, missing-doc and public-doc redeem return 401 or 400.
  - Redeem sets an unlock cookie with `Max-Age` equal to the remaining link lifetime (1790 s for a 1800 s link, minutes after mint). The unlock cookie is `Max-Age=7200; Path=/; HttpOnly; SameSite=Lax`, plus `Secure` in the production build.
- **Share mint:** anonymous and a non-whitelisted customer get 403, the admin gets a URL, and a public document returns 400 "not locked". The docs' frontend redeem route returns 302 with `Set-Cookie` and `Referrer-Policy: no-referrer`.
- **Writes:**
  - Client-set `hash` and `version` are ignored.
  - `enabled:true` without a password returns 400 `ValidationError`, on both create and update of a public doc.
  - Admin `enabled:false` alone disables and bumps the version, so an old cookie is rejected after re-enabling. A non-whitelisted `enabled:false` alone is a silent no-op.
  - `password:null` clears, and a password change bumps the version and invalidates old cookies.
  - Anonymous REST and GraphQL writes return 403.
  - The hash never appears in REST or GraphQL, for admin, cookie holders or `showHiddenFields=true`.
  - DB inspection: hash is `scrypt-v1$...` and `body` is `enc-v1$...` in both `pages` and `_pages_v`. `secretNote`, which is not listed in `encryptFields`, is plaintext, as documented.
- **Custom whitelist:**
  - `createWhitelistUsers(editorPredicate)` keeps admins working and also lets an `editor`-role customer read.
  - A raw `whitelistUsers` function makes the admin see a stub. A plain `enabled:false` save is a no-op, and a stub-shaped admin save is rejected by validation. Both match the docs.
- **Caching:** REST and GraphQL reads of the protected collection return `Cache-Control: private, no-store` with `Vary: ... Cookie`. The Next page returns `no-store`, and `/pages/999` returns 404.
- **Admin UI:** the password panel renders with proper `<label for>` associations ("Password protect this document", "New password", "Confirm password"; `autocomplete=new-password`). An admin edit and Publish of a locked doc saves correctly: title updated, body re-encrypted once, hash and version preserved.
- **Doctor:** on deliberately bad code (raw `findByID` with `overrideAccess:true` in a route, `!!user`, `showHiddenFields`, hash read, `createShareLink` without a guard, a raw page read) it emits 14 FAILs, including C-BOOL-USER, C-HASH-EXPOSE, C-MINT-AUTH, C-OVERRIDE-TRUE and C-SHOW-HIDDEN. On my app it PASSes the gated page and mint code and WARNs on versions and public read.
- **Packaging:**
  - The tarball has `dist/`, `scripts/doctor.mjs`, `README.md`, `CHANGELOG.md`, `MIGRATION.md`, `LICENSE` (MIT) and `package.json`, and no docs or `src`.
  - Peers are `payload ^3`, `@payloadcms/ui` (optional) and `react` (optional).
  - All four entries (root, `/client`, `/next`, `/admin`) typecheck under `moduleResolution: bundler`. `assertSameOrigin` is still exported, as the changelog's Deprecated note says.
  - `next build` succeeds with no `ignoreBuildErrors`, after `payload migrate:create initial` and `payload migrate`. `next start` behaves as in dev.
- **Init-time validation:** an unknown slug throws `documentPasswordPlugin: unknown collection "nope"`. `tokenExpiration` above 30 days throws. `formatClearUnlockSetCookieHeader('a')` works with one argument.

## Not tested or unconfirmed
- Real Redis (only a fake client), `findDistinct` (the REST route `/api/pages/distinct` returned 404 in Payload 3.96, so the changelog claim could not be exercised over HTTP), an empty `trustedOrigins` list end to end (only a missing or foreign Origin was exercised), and that the ioredis client satisfies `RedisLike`.
- Keyboard-only and screen-reader use of the admin panel (only label associations were inspected).

## Previous findings (0.1.0 review): status in 0.1.1

Caveat: `document-password-review.md` could not be read (denied by the permission system). Rows use the IDs cited in `CHANGELOG.md` 0.1.1, with each row's meaning taken from the changelog text. If the old review has IDs not cited in the changelog, they are not covered here.

| ID | Status | Evidence I observed |
| --- | --- | --- |
| CRITICAL-1 (select bypass) | FIXED | `GET /api/pages/1?select[body]=true` returns `{"id":1,"passwordProtected":true,"body":""}` |
| CRITICAL-2 (encryptFields via select/populate) | FIXED | `select[body]` and `depth=2&populate[pages][body]` return a stub. DB holds `enc-v1$...`. But see H-2 for the RSC helper path |
| HIGH-1 (where/sort oracles) | FIXED | Matching and non-matching `where`/`sort`/`count` probes give identical results in REST and GraphQL. Versions broken, see H-1 |
| HIGH-2 (X-Forwarded-For bypass) | FIXED | XFF and X-Real-IP requests still got 429 on a blocked document |
| HIGH-3 (id spelling bypass) | FIXED | `01`, `1.0`, `%31`, `1e0`, `+1`, `0x1`, `0001.000` all hit the same bucket (429) |
| HIGH-4 (samples don't typecheck) | FIXED | `tsc --noEmit` clean on the docs' config, mint, page and UnlockClient samples after `generate:types` |
| HIGH-5 (share mint lacks privilege check) | FIXED | Customer and anonymous mint return 403, admin gets a URL |
| HIGH-6 (whitelist example breaks admins) | FIXED | `createWhitelistUsers` keeps admin reads working; a raw function behaves as documented |
| MEDIUM-1 (lock lacks Origin check) | FIXED | Lock with no or foreign Origin returns 403 |
| MEDIUM-2 (client-set hash/version) | FIXED | PATCH with `hash:"evil", version:99` ignored, DB still scrypt and version 1 |
| MEDIUM-3 (enable with no password) | FIXED | `{"enabled":true}` on create and update returns 400 ValidationError |
| MEDIUM-4 (`passwordProtected` virtual field) | FIXED | Present on stubs and full docs, selectable in GraphQL and REST |
| MEDIUM-5 (limiter failure, 503) | NOT FIXED | A throwing or hanging Redis client yields 429 `Too many unlock attempts`, never 503 (M-1) |
| MEDIUM-6 (doctor weaknesses) | FIXED | Bad sample code produced 14 FAILs, including C-MINT-AUTH and `!!user`. Residual false positive: M-4 |
| MEDIUM-7 (unknown slug throws) | FIXED | `documentPasswordPlugin: unknown collection "nope"` thrown at init |
| MEDIUM-8 (trustedOrigins in non-prod) | COULD NOT TEST | Missing and foreign Origin return 403 in dev and prod builds. An empty `trustedOrigins: []` was not run over HTTP |
| LOW-1 (per-document DoS trade-off documented) | FIXED | Correct password returns 429 during the window, and the docs state this |
| LOW-2 (Retry-After) | FIXED | `retry-after: 59` falling to 52 on 429 |
| LOW-3 (cache headers) | FIXED | `private, no-store` and `Vary: Cookie` on REST, GraphQL and the page. Edge case: L-6 |
| LOW-4 (token typ and canonical signature) | FIXED | Share token as cookie and cookie as share token both rejected. A padded signature gives a stub |
| LOW-5 (share cookie lifetime) | FIXED | `Max-Age=1790` for an 1800 s link |
| LOW-6 (TTL ceiling) | FIXED | `tokenExpiration: 99999999` throws at init. Integer strictness: L-4 |
| LOW-7 (`formatClearUnlockSetCookieHeader` one arg) | FIXED | `formatClearUnlockSetCookieHeader('a')` returns `a=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax` |
| LOW-8 (admin input labels) | FIXED | `input[type=password]` elements have `label[for]` text "New password" and "Confirm password" |
| LOW-9 (uniform 401) | FIXED | Public, missing and wrong-password unlock all return an identical 401 body |
| LOW packaging (docs, LICENSE) | FIXED | Tarball has LICENSE and no `docs/`. Dead README links remain: D-1 |

Tally: 24 FIXED, 1 NOT FIXED (MEDIUM-5), 1 COULD NOT TEST (MEDIUM-8). That is 26 rows for 26 IDs found in the changelog, covering CRITICAL-1/2, HIGH-1 to 6, MEDIUM-1 to 8, LOW-1 to 9 and LOW packaging.
