# Configuration

All options on `documentPasswordPlugin({ ... })`:

| Option | Type | Default | Notes |
| --- | --- | --- | --- |
| `collections` | `string[]` | — | **Required.** Collection slugs to protect. A slug that does not exist makes the plugin throw `documentPasswordPlugin: unknown collection "<slug>"` on init |
| `tokenExpiration` | `number` | `7200` | Unlock cookie lifetime in seconds. Positive **integer**, at most 30 days (`MAX_TOKEN_TTL_SECONDS` = 2592000); otherwise the plugin throws `... must be a positive integer number of seconds no greater than 2592000` on init |
| `cookiePrefix` | `string` | `'payload-pp'` | Cookie name prefix |
| `trustedOrigins` | `string[]` | — | **Required** (in the TypeScript type and in every environment). Origins (scheme + host + port) allowed to call unlock and lock; a trailing slash is ignored. An empty list logs a `console.warn` at init and every unlock/lock answers 403; with `NODE_ENV=production` init throws. A request with a missing or foreign `Origin` answers 403, except that a `Referer` from a trusted origin is accepted when `Origin` is absent |
| `whitelistUsers` | `(args) => boolean \| Promise<boolean>` | admin / `canUpdate` | Who may read locked docs without unlock **and** who may switch protection off with `enabled: false` alone. A custom function **replaces** the default |
| `encryptFields` | `string[]` | — | Top-level string fields to encrypt at rest when locked |
| `publicFields` | `string[]` | — | Top-level field names (no dots; not `passwordProtection` / `passwordProtected`; not also in `encryptFields`, which throws on init) that anyone may filter, sort and select distinct values on, and that stay **unredacted on locked stubs**. See [Querying protected collections](#querying-protected-collections) |
| `rateLimiter` | `RateLimiter` | in-memory | Pass Redis adapter for multi-instance. Keyed per document, never per IP |
| `enableShareLinks` | `boolean` | `false` | Adds `GET /:id/share/redeem` |
| `shareLinkExpiration` | `number` | — | **Mint-side convention only.** Positive integer, at most 2592000. Pass the same value as `ttlSeconds` to `createShareLink`. Not applied automatically. Suggested default: `3600` |

## Whitelist semantics

The default whitelist is **not** `Boolean(user)`. It allows `canUpdate` / admin roles, and Payload admin users (`collection: 'users'`). Public auth on another collection is not whitelisted.

A custom `whitelistUsers` **replaces** the default, it does not extend it. That matters for the admin panel too: an admin who is not covered by your predicate is treated as an anonymous visitor, so the admin form is fed a locked stub and a save from that form cannot disable protection (`enabled: false` alone is honoured only for whitelisted users). To keep the default and add your own rule, wrap it with `createWhitelistUsers`, which ORs the default privilege check with your predicate:

```ts
import {
  createWhitelistUsers,
  documentPasswordPlugin,
} from '@clearlyinnovative/payload-plugin-document-password'

documentPasswordPlugin({
  collections: ['pages'],
  trustedOrigins: ['https://your.app'],
  whitelistUsers: createWhitelistUsers(({ user }) =>
    Boolean(user && (user as { roles?: string[] }).roles?.includes('editor')),
  ),
})
```

Keep this stricter than "any authenticated user." See [Security](/security/).

Whitelisted users also control password changes: a create or update that includes `passwordProtection.password` (a new password, `''` or `null`) by a user who is not whitelisted answers **403** Forbidden, without echoing any content. Server code that calls the Local API without a `user` (or with `context: { documentPasswordInternal: true }`) is trusted. Other field edits by non-whitelisted users are unaffected, so still restrict `access.update` on protected collections.

## Querying protected collections

Readers who are not whitelisted (anonymous visitors, non-whitelisted users, and server Local API calls with no `user` and no internal context) may filter, sort or select distinct values on a protected collection only by:

- `id`, `createdAt`, `updatedAt`, `_status`, `passwordProtection.enabled`
- paths rooted at a `publicFields` entry (group sub-paths included)

Anything else answers **HTTP 400** (GraphQL: `errors` and `Pages: null`) with a message such as `Password-protected content: filtering on "body" is not allowed. Only id, createdAt, updatedAt, _status, passwordProtection.enabled and the plugin's publicFields can be queried without access.` The message names the path, never the compared value. Predicates are no longer silently dropped, and locked documents are not excluded: a filter on an allowed path returns locked documents as stubs.

The same rule applies when another collection filters through a relationship, upload or join (`/api/posts?where[page.body]` is a 400; `page.slug` works if `slug` is public), to the `joins` argument, and to bulk update/delete `where`.

If your site looks pages up by slug, make the slug public:

```ts
import { documentPasswordPlugin } from '@clearlyinnovative/payload-plugin-document-password'

documentPasswordPlugin({
  collections: ['pages'],
  trustedOrigins: ['https://your.app'],
  // Anyone can filter by slug, and the slug stays visible on locked stubs.
  publicFields: ['slug'],
})
```

A public field is public even for locked documents, so never list a field whose value is secret. On the server, prefer `findPasswordGated` (it loads with the internal context so you can filter on any field, then gates each result for the visitor) over a raw `payload.find`. Passing a privileged `user` or `context: { documentPasswordInternal: true }` also lifts the restriction, but then you must gate the output yourself.

## Token lifetimes

`tokenExpiration`, `createUnlockToken`'s `ttlSeconds` and `createShareLink`'s `ttlSeconds` must be positive integers no larger than 30 days (2592000 seconds, exported as `MAX_TOKEN_TTL_SECONDS`). Larger, zero, negative or non-integer values throw instead of silently minting a near-permanent token. The same applies to `shareLinkExpiration`. A mint endpoint should validate any `ttlSeconds` it accepts from a request (see [Share links](/recipes/share-links)).

## Example: production-shaped config

```ts
import {
  documentPasswordPlugin,
  createRedisRateLimiter,
} from '@clearlyinnovative/payload-plugin-document-password'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { buildConfig } from 'payload'
import Redis from 'ioredis'

const redis = new Redis(process.env.REDIS_URL!)

export default buildConfig({
  secret: process.env.PAYLOAD_SECRET!,
  db: sqliteAdapter({ client: { url: process.env.DATABASE_URI! } }),
  collections: [{ slug: 'pages', fields: [{ name: 'body', type: 'textarea' }] }, { slug: 'pressReleases', fields: [{ name: 'body', type: 'textarea' }] }],
  plugins: [
    documentPasswordPlugin({
      collections: ['pages', 'pressReleases'],
      trustedOrigins: ['https://www.example.com', 'https://example.com'],
      tokenExpiration: 60 * 60 * 4,
      encryptFields: ['body'],
      enableShareLinks: true,
      rateLimiter: createRedisRateLimiter({
        redis,
        windowMs: 60_000,
        maxAttempts: 5,
      }),
    }),
  ],
})
```

Deep dives: [Redis](/recipes/redis) · [encryptFields](/recipes/encrypt-fields) · [Share links](/recipes/share-links)
