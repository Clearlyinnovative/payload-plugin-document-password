# Next.js & Local API

Payload Local API defaults to `overrideAccess: true`, which skips access control but not the plugin's gate: a raw call with no `user` returns the locked stub (even after the visitor unlocks, because it cannot see their cookie), and a call with a privileged `user` or the internal context returns the full document. The gated loaders below do both halves correctly.

## End-to-end public page (copy this)

This is the missing glue: **load → if stub, show unlock form → after unlock, refresh → show content**.

```tsx
// app/pages/[id]/page.tsx
import { withPasswordGateByID } from '@clearlyinnovative/payload-plugin-document-password/next'
import config from '@payload-config'
import { notFound } from 'next/navigation'
import { cookies, headers } from 'next/headers'
import { getPayload, NotFound } from 'payload'
import { UnlockClient } from './UnlockClient' // see below

type Args = { params: Promise<{ id: string }> }

export default async function Page({ params }: Args) {
  const { id } = await params
  const payload = await getPayload({ config })
  // Logged-in admins/editors should not see "Locked" on the public page:
  const { user } = await payload.auth({ headers: await headers() })
  // A missing id makes Payload throw NotFound; turn only that into a 404.
  const doc = await withPasswordGateByID({
    payload,
    collection: 'pages',
    id,
    nextCookies: await cookies(),
    ...(user ? { user } : {}),
  }).catch((error: unknown) => {
    if (error instanceof NotFound) notFound()
    throw error // database outages and other errors must stay errors
  })

  if (doc.passwordProtected === true) {
    return (
      <div>
        <h1>Locked</h1>
        <UnlockClient collection="pages" id={id} />
      </div>
    )
  }

  return (
    <article>
      <h1>{String(doc.title ?? id)}</h1>
      <p>{String(doc.body ?? '')}</p>
    </article>
  )
}
```

```tsx
// app/pages/[id]/UnlockClient.tsx
'use client'

import { UnlockForm } from '@clearlyinnovative/payload-plugin-document-password/client'
import { useRouter } from 'next/navigation'

export function UnlockClient(props: { collection: string; id: string }) {
  const router = useRouter()
  return (
    <UnlockForm
      collection={props.collection}
      id={props.id}
      onUnlocked={() => router.refresh()}
    />
  )
}
```

Same-origin assumption: the browser page and `/api/.../unlock` share a site so the unlock `Set-Cookie` is sent on the next RSC/fetch. Split frontend/API hosts need cookie `Domain`, CORS, and matching `trustedOrigins` — see [Unlock flow](/guide/unlock-flow).

## Prefer gated loaders

```ts
import { findPasswordGatedByID } from '@clearlyinnovative/payload-plugin-document-password'
import { withPasswordGateByID } from '@clearlyinnovative/payload-plugin-document-password/next'
import { cookies } from 'next/headers'

// Portable (any runtime with a Cookie header):
const portable = await findPasswordGatedByID({
  payload,
  collection: 'pages',
  id,
  cookies: request.headers.get('cookie') ?? undefined,
})

// App Router RSC:
const gated = await withPasswordGateByID({
  payload,
  collection: 'pages',
  id,
  nextCookies: await cookies(),
})
```

These helpers load with `DOCUMENT_PASSWORD_INTERNAL_CONTEXT` (skip collection afterRead stub), then apply the visitor gate once using your cookies. For an unlocked or whitelisted visitor they also **decrypt `encryptFields`**, so the page above renders plaintext, not `enc-v1$...` ciphertext. They use the plugin-configured `whitelistUsers` and `cookiePrefix` unless you pass your own, and gate nested protected documents when `depth > 0`. Loading with the internal context is required: a plain `payload.findByID` without cookies returns `{ id, passwordProtected: true }`, and re-gating that stub can never restore the body even after unlock.

### Unknown ids

Payload throws `NotFound` when the id does not exist, which would surface as a 500. Map only that error to a 404 and rethrow everything else, so a database outage is not reported as "page not found" (the page above does this):

```ts
import { withPasswordGateByID } from '@clearlyinnovative/payload-plugin-document-password/next'
import { notFound } from 'next/navigation'
import { cookies } from 'next/headers'
import { NotFound, type Payload } from 'payload'

export async function loadPage(payload: Payload, id: string) {
  return withPasswordGateByID({
    payload,
    collection: 'pages',
    id,
    nextCookies: await cookies(),
  }).catch((error: unknown) => {
    if (error instanceof NotFound) notFound()
    throw error
  })
}
```

## Caching and dynamic rendering

Responses in which a protected document passes the gate send `Cache-Control: private, no-store` and `Vary: Cookie`, including responses of other collections or globals that populate a protected document. Pages that read gated documents depend on the visitor's cookies, so they must be rendered dynamically: using `cookies()` already opts the route out of static rendering, but do not wrap the loader in `unstable_cache` or put a CDN rule in front of the REST/GraphQL routes that caches them.

## Decision tree

```mermaid
flowchart TD
  A[Need a document for a public response?] --> B{Using Local API / RSC?}
  B -->|Yes| C[findPasswordGatedByID / withPasswordGateByID]
  B -->|REST/GraphQL with plugin installed| D[afterRead gates automatically]
  C --> E[Return gated doc or stub]
  D --> E
  A --> F{Custom endpoint?}
  F -->|Yes| G[Always gate before respond]
  G --> E
```

## Required practices

1. Do not treat Local API results as public-safe.
2. Forward cookies into the gate helpers. Pass `user` when the request is authenticated; the helpers evaluate the plugin-configured `whitelistUsers` (not just the default policy) against it.
3. Prefer `overrideAccess: false` when the call should respect public access.
4. Run the [doctor](/guide/doctor) on your app before ship.
5. `trustedOrigins` is required and must match the exact page Origin (including port), e.g. `http://localhost:3000`; an empty list makes unlock answer 403.
6. For content filters such as slug lookups use `findPasswordGated` (or declare `publicFields: ['slug']` for REST/GraphQL). A raw server `payload.find` with a `where` on a non-public field and no `user` answers 400.
7. The gated loaders evaluate the configured whitelist for the `user` you pass; custom code that uses `overrideAccess: true` or the internal context is responsible for gating its own output.

Collection `afterRead` also gates REST, GraphQL, and Local API when the plugin is installed. Still use the helpers on custom endpoints and RSC so cookies/user are forwarded correctly.
