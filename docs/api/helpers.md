# Helpers & gate

## Gated loaders

Prefer the find helpers (`findPasswordGatedByID`, `findPasswordGated`, `withPasswordGateByID`, `withPasswordGateFind`). They load with the internal context, so server-side content filters such as slug lookups work on any field, and then gate every result for the visitor.

### `findPasswordGatedByID(args)` / `findPasswordGated(args)`

Local API wrappers: `findByID` / `find` with `DOCUMENT_PASSWORD_INTERNAL_CONTEXT`, then gate results with visitor cookies.

| Arg | Notes |
| --- | --- |
| `payload` | Payload instance |
| `collection` | Slug |
| `id` | For ByID |
| `cookies?` | Cookie header |
| `user?` | User for the whitelist check |
| `whitelistUsers?` | Sync or async predicate. Defaults to the **plugin-configured** `whitelistUsers`, else the default privileged-user policy |
| `cookiePrefix?` | Defaults to the plugin-configured prefix |
| `depth?` / `draft?` | Forwarded to Local API |

What the gate does with the result:

- Unlocked (valid cookie) or whitelisted readers get the full document with `encryptFields` **decrypted** and the hash stripped.
- Everyone else gets the stub `{ id, passwordProtected: true, ...publicFields }` (plus `''` for required text-like fields and `[]` for required arrays/blocks; see [Unlock flow](/guide/unlock-flow)).
- Nested protected documents are gated too when `depth > 0`.

The internal context avoids a double-gate bug: collection afterRead would otherwise stub first, and the helper could never unlock from cookies. Because the load itself is not restricted, **you** choose the `where`; the visitor only ever receives gated results. Next wrappers: [Next API](/api/next).

### `getPasswordGatedDoc(args)`

Pure gate over an already-loaded document (applies stub / decrypt / whitelist / cookie verify). Use it only when you cannot use the find helpers; they are the recommended route.

| Arg | Required | Notes |
| --- | --- | --- |
| `doc` | yes | Document record |
| `collection` | yes | Slug |
| `secret` | yes | HMAC secret |
| `cookies?` | | Cookie header string |
| `cookiePrefix?` | | Default `payload-pp` |
| `user?` | | For whitelist |
| `whitelistUsers?` | | Override. **Must be synchronous**: an async function fails closed to the stub |
| `payload?` | | When given and the plugin is installed, the configured `cookiePrefix`, `whitelistUsers` (sync only) and `encryptFields` apply unless passed here |
| `encryptFields?` | | Fields to decrypt on full returns. Without `payload` the helper cannot see plugin options, so nothing is decrypted unless you pass this |

## After-read helpers

| Export | Role |
| --- | --- |
| `gateDocumentAfterRead` | Gate one doc |
| `gateDocumentsAfterRead` | Gate a list |
| `gateDocumentTree` | Gate a doc and nested relation objects that look like locked docs |
| `hasValidUnlock` | Boolean cookie verify for claims |
| `DEFAULT_COOKIE_PREFIX` | `'payload-pp'` |
| `defaultWhitelistUsers` | admin / `canUpdate` |

### `gateDocumentTree(args)`

Walks children **only** (no infinite self-recursion). Use when `depth > 0` responses may embed locked related docs.

## Whitelist

| Export | Role |
| --- | --- |
| `isPrivilegedUnlockUser({ user })` | Shared privilege check; `doc` is optional, so `isPrivilegedUnlockUser({ user: req.user })` is the standard guard for custom endpoints (for example share minting) |
| `createWhitelistUsers(predicate)` | OR default privilege with a host predicate `(args) => boolean \| Promise<boolean>`; use it instead of a bare `whitelistUsers` function so admins keep working |
| `defaultWhitelistUsers` | Default plugin whitelist |

## Read-path guarantees (REST, GraphQL, Local API)

- **Query restrictions.** For readers who are not whitelisted (including a server Local API call with no `user` and no internal context), `where`, `sort` and distinct on a protected collection may only use `id`, `createdAt`, `updatedAt`, `_status`, `passwordProtection.enabled` and paths rooted at a `publicFields` entry. Anything else answers **400** (`Password-protected content: filtering on "<path>" is not allowed. ...`, with `sorting by` / `selecting distinct values of` variants); nothing is dropped silently and the compared value is never echoed. Whitelisted users and reads with `DOCUMENT_PASSWORD_INTERNAL_CONTEXT` are unaffected.
- **Through relationships.** Other collections cannot filter or sort *through* a relationship, upload or join into a protected collection (`/api/posts?where[page.body]` is a 400); only the same allowlist applies on the remote side (`page.slug` works when `slug` is public). This also covers the `joins` argument and the `where` of bulk update/delete (a Local API call without a user is trusted for writes).
- **Versions and drafts.** The version wrapper (`id`, `parent`, `createdAt`, `updatedAt`, `latest`) is visible; unprivileged readers get each `version` object stubbed, and the unlock cookie never unlocks history. Whitelisted users, admins and the internal context get full versions with `encryptFields` decrypted and the hash stripped. Snapshots saved while protection was disabled are returned as saved. For unprivileged readers the version `where`/`sort` allowlist is `id`, `parent`, `latest`, `autosave`, `createdAt`, `updatedAt`, `version._status`, `version.<publicField>` and `version.passwordProtection.enabled`.
- **Caching.** Any response in which a protected document passes the gate, including population from other collections or globals, responds `Cache-Control: private, no-store` and `Vary: Cookie`. Do not cache these routes at a CDN, and render Next pages that read gated documents dynamically.
- **Stubs.** A locked document is `{ id, passwordProtected: true, ...publicFields }` plus `''` for required text/textarea/email/code fields and `[]` for required array/blocks fields (so GraphQL non-null fields resolve). Timestamps, `_status`, dates, numbers, selects and optional fields are omitted (null in GraphQL). Required selects, numbers and rich text are not faked: selecting one on a locked document in GraphQL errors.
