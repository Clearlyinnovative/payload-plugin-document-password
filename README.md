# Payload document password plugin

Per-document password gate for Payload CMS 3. Opt a collection in once. Editors lock **a specific document** by setting a password on that document in admin. Public reads of a locked document return a stub until the visitor unlocks.

This is not collection-wide protection. Unlocked documents in the same collection stay public.

**Docs:** the full documentation (guides, API reference, security model, recipes) is a VitePress site built from the `docs/` folder of the source repository. It is not shipped in the npm tarball, so this README is self-contained: install, minimal config, a Next.js page, and a security summary. Once the repository and GitHub Pages are enabled the site is at https://clearlyinnovative.github.io/payload-plugin-document-password/.

## Install

The package is not published to npm yet and the GitHub repository is private, so install from a tarball:

```bash
# in a checkout of this repo (prepack builds dist from a clean state)
npm install && npm pack
# in your Payload app
npm install ../payload-plugin-document-password/clearlyinnovative-payload-plugin-document-password-<version>.tgz
```

Once published: `npm install @clearlyinnovative/payload-plugin-document-password`.

Requires Node.js 20+ and Payload 3 (`payload` is a required peer dependency). Upgrading? See [MIGRATION.md](MIGRATION.md) and [CHANGELOG.md](CHANGELOG.md).

## Usage

```ts
import { buildConfig } from 'payload'
import { documentPasswordPlugin } from '@clearlyinnovative/payload-plugin-document-password'

export default buildConfig({
  // ...
  plugins: [
    documentPasswordPlugin({
      collections: ['pages'],
      // Required in every environment (an empty list makes unlock/lock answer 403):
      trustedOrigins: ['https://your.app'],
    }),
  ],
})
```

After install run `npx payload generate:importmap` (admin components) and `npx payload generate:types` (so `doc.passwordProtection` and the collection slugs typecheck), then lock a document in admin.

The plugin adds password-protection fields, an `afterRead` gate, and unlock/lock endpoint descriptors to each listed collection.

Optional options:

- `tokenExpiration` — unlock cookie lifetime in whole seconds (positive integer, default `7200`, maximum 30 days)
- `cookiePrefix` — cookie name prefix (default `payload-pp`)
- `trustedOrigins` — **required** (also in the TypeScript type); CSRF allow-list for unlock and lock. An empty list logs a `console.warn` at init and every unlock/lock request answers 403; with `NODE_ENV=production` init throws
- `publicFields` — top-level field names (for example `['slug']`) that anyone may filter and sort on and that stay visible on locked stubs. See "Querying protected collections" below
- `whitelistUsers` — who may read locked docs without unlock (default: Payload `users` / `canUpdate` / admin roles — **not** bare `{ id }`). A custom function replaces the default; wrap it in `createWhitelistUsers`
- `encryptFields` — top-level string fields to encrypt at rest when locked (e.g. `['body']`)
- `rateLimiter` — pass `createRedisRateLimiter({ redis, windowMs, maxAttempts })` for multi-instance
- `enableShareLinks` — adds `GET /:id/share/redeem` for time-boxed preview links
- `shareLinkExpiration` — mint-side convention (positive integer seconds, at most 30 days) you pass as `ttlSeconds` to `createShareLink`; not applied automatically

Entry points:

- `@clearlyinnovative/payload-plugin-document-password` — plugin + helpers
- `.../client` — `UnlockForm`, `useDocumentUnlock`
- `.../next` — `withPasswordGateByID`, `withPasswordGateFind`
- `.../admin` — `PasswordProtectionField` (auto-registered), badge/cell helpers

## How to lock a specific document

1. Run `npx payload generate:importmap` after install.
2. Open the document in the Payload admin UI.
3. Use the **Document password** panel (enable, set + confirm password, apply), then save.

Only that document is locked. Other documents in the collection are unchanged. Changing or clearing the password bumps a server-controlled version and invalidates existing unlock cookies for that document.

## Public unlock flow

1. A public read of a locked document returns a stub: `{ id, passwordProtected: true, ...publicFields }`. Required text-like fields are `''` and required arrays/blocks `[]` (so GraphQL non-null fields resolve); timestamps, `_status`, dates, numbers, selects and optional fields are omitted.
2. The client `POST`s the password to the document unlock endpoint (`POST /:id/unlock`).
3. On success, the response sets a **signed** unlock cookie (HMAC capability token). The cookie value is never the plaintext password.
4. The client refetches the document with that cookie. The `afterRead` gate returns the full document when the token verifies for that collection, id, and password version.

`POST /:id/lock` clears the scoped unlock cookie for that document.

## Local API / Next.js (required for public surfaces)

Payload's Local API defaults to `overrideAccess: true`, which skips access control but not the plugin's gate. A raw `payload.findByID` with no `user` therefore returns the locked stub, even for a visitor who has unlocked the page (it cannot see their unlock cookie). One called with a privileged `user` or the plugin's internal context returns the full document, which must not reach a visitor. Use the gated loaders on every visitor-facing path. They load with the plugin's internal context, then gate the result for the visitor (unlock cookie or whitelisted user), decrypt `encryptFields` for full results, and apply the plugin-configured `whitelistUsers` and `cookiePrefix` unless you pass your own:

```ts
import { findPasswordGatedByID } from '@clearlyinnovative/payload-plugin-document-password'

const gated = await findPasswordGatedByID({
  payload,
  collection: 'pages',
  id,
  cookies: request.headers.get('cookie') ?? undefined,
})
```

A minimal Next.js App Router page (`UnlockForm` from the `/client` entry refreshes the route after a successful unlock):

```tsx
// app/pages/[id]/page.tsx
import { withPasswordGateByID } from '@clearlyinnovative/payload-plugin-document-password/next'
import config from '@payload-config'
import { notFound } from 'next/navigation'
import { cookies, headers } from 'next/headers'
import { getPayload, NotFound } from 'payload'
import { UnlockClient } from './UnlockClient'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  const doc = await withPasswordGateByID({
    payload,
    collection: 'pages',
    id,
    nextCookies: await cookies(),
    ...(user ? { user } : {}),
  }).catch((error: unknown) => {
    // Only a missing id is a 404; database or access errors must stay errors.
    if (error instanceof NotFound) notFound()
    throw error
  })

  if (doc.passwordProtected === true) {
    return <UnlockClient collection="pages" id={id} />
  }
  return <article><h1>{String(doc.title ?? id)}</h1></article>
}
```

```tsx
// app/pages/[id]/UnlockClient.tsx
'use client'

import { UnlockForm } from '@clearlyinnovative/payload-plugin-document-password/client'
import { useRouter } from 'next/navigation'

export function UnlockClient(props: { collection: string; id: string }) {
  const router = useRouter()
  return <UnlockForm collection={props.collection} id={props.id} onUnlocked={() => router.refresh()} />
}
```

Collection `afterRead` also gates REST, GraphQL and Local API reads when the plugin is installed. Any response in which a protected document passes the gate, including one populated from another collection or a global, carries `Cache-Control: private, no-store` and `Vary: Cookie`; do not cache it at a CDN.

## Querying protected collections

Readers who are not whitelisted (anonymous visitors, non-whitelisted users, and server Local API calls with no `user`) may filter, sort or select distinct values on a protected collection only by `id`, `createdAt`, `updatedAt`, `_status`, `passwordProtection.enabled` and paths under a `publicFields` entry. Anything else answers **HTTP 400**; predicates are never silently dropped. The same rule applies through relationships, uploads, joins and bulk `where`. If you look pages up by slug, add `publicFields: ['slug']` (the slug is then public even for locked documents) or use the gated helpers (`findPasswordGated`) on the server.

Versions and drafts are supported: unprivileged readers get stubbed `version` objects, whitelisted users and admins get full versions, and the unlock cookie never unlocks history.

## Writes

Any create or update that includes `passwordProtection.password` (a new password, `''` or `null`) needs a whitelisted user, otherwise it answers **403**. Server code calling the Local API without a `user` is trusted. Also restrict `access.update` on protected collections to the people who should edit them.

## Security summary

- Passwords are stored as versioned scrypt hashes, never plaintext, and the hash field is not readable through any API.
- The unlock cookie is an HMAC-signed token bound to collection, document id, password version and expiry (not the password). Changing the password invalidates old cookies. Share tokens and unlock cookies are not interchangeable.
- Unlock and lock require an `Origin` (or, when `Origin` is absent, a `Referer`) from `trustedOrigins`; otherwise 403.
- Unlock attempts are rate limited per document (never per IP). A blocked attempt answers 429 with `Retry-After`; a failing limiter backend answers 503. Use `createRedisRateLimiter` when running more than one instance.
- The per-document bucket means anyone can use up a document's attempts and temporarily stop real visitors from unlocking it. This is a documented trade-off.
- Out of scope: media and file URLs are not gated, a leaked `payload.secret` forges unlock tokens, and custom code that loads documents with `overrideAccess: true` must gate its own output.

The full threat model is in the repository docs (`docs/security/index.md`).

## Security doctor (for your app)

The doctor audits **your Payload app**, not this plugin package. It:

1. Discovers collections passed to `documentPasswordPlugin({ collections })`
2. Locates those collection configs and reviews endpoints, afterRead, access, versions/drafts
3. Finds every load/return path for those secure docs (`find` / `findByID` / custom endpoints / public routes)
4. Fails if any path returns content without a gated loader (`getPasswordGatedDoc`, `findPasswordGated*`, `withPasswordGate*`, `gateDocument*`)

Files that only forward to the plugin's `/unlock`, `/lock` or `/share/redeem` URLs are not treated as load paths. It is a heuristic aid, not proof.

```bash
npx document-password-doctor .
```
