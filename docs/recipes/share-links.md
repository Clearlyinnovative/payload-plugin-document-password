# Share links

## Why

A locked document has **one** visitor password. That does not fit “give this one person a temporary peek.”

Share links solve that without handing out the editor password or unlocking the page for everyone:

| Situation | What you do |
| --- | --- |
| PR embargo | Email a journalist a 2-hour preview URL before public launch |
| Client review | Send the client a 48-hour link to a locked landing page |
| Legal / compliance | Let counsel open the doc once; link dies when it expires or the password changes |

The visitor never learns the document password. They open a signed URL; redeem sets the same unlock cookie the password flow would. When the TTL ends — or you rotate the password — the link stops working.

Off by default. Only mint links on a **trusted server** (admin action, CMS job), never from the public.

```mermaid
flowchart LR
  Editor[Editor / agency] -->|createShareLink| Link[Preview URL]
  Link -->|email / Slack| Reviewer[Journalist / client]
  Reviewer -->|GET redeem| Cookie[Unlock cookie]
  Cookie --> Read[Can read locked doc until exp]
```

## Enable

```ts
import { documentPasswordPlugin } from '@clearlyinnovative/payload-plugin-document-password'

documentPasswordPlugin({
  collections: ['pages'],
  trustedOrigins: ['https://your.app'],
  enableShareLinks: true,
  // Convention for your mint code, not auto-applied:
  shareLinkExpiration: 3600,
})
```

This injects `GET /api/{collection}/:id/share/redeem?token=...`.

## Mint a link (trusted server action / endpoint)

Only privileged users may mint. Merely checking that someone is logged in is **not** enough: any logged-in customer would be able to mint a link to any locked document. Guard with `isPrivilegedUnlockUser({ user: req.user })` (or your own `whitelistUsers` predicate), load the document through the internal context, and sign with `req.payload.secret`, which is the secret the redeem endpoint verifies against (not `config.secret`).

```ts
// endpoints/mintShareLink.ts
import {
  createShareLink,
  DOCUMENT_PASSWORD_INTERNAL_CONTEXT,
  isPrivilegedUnlockUser,
  MAX_TOKEN_TTL_SECONDS,
} from '@clearlyinnovative/payload-plugin-document-password'
import type { PayloadHandler } from 'payload'

/** Example: admin-only custom endpoint that returns a preview URL. */
export const mintShareLink: PayloadHandler = async (req) => {
  if (!isPrivilegedUnlockUser({ user: req.user })) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }

  const id = String(req.routeParams?.id ?? '')
  // Must bypass the afterRead stub, otherwise you only see `passwordProtected: true`
  // and mint fails with "Document is not locked". No showHiddenFields needed.
  const doc = await req.payload.findByID({
    collection: 'pages',
    id,
    overrideAccess: true,
    req,
    context: { [DOCUMENT_PASSWORD_INTERNAL_CONTEXT]: true },
  })

  const protection = doc.passwordProtection as
    | { enabled?: boolean; version?: number }
    | undefined
  if (!protection?.enabled || typeof protection.version !== 'number') {
    return Response.json({ error: 'Document is not locked' }, { status: 400 })
  }

  // Validate the caller's ttl: createShareLink throws on anything that is not a
  // positive integer of at most 30 days, which would surface as a raw 500.
  const body = (await req.json?.().catch(() => undefined)) as
    | { ttlSeconds?: unknown }
    | undefined
  const ttlSeconds = body?.ttlSeconds ?? 60 * 30
  if (
    typeof ttlSeconds !== 'number' ||
    !Number.isInteger(ttlSeconds) ||
    ttlSeconds < 1 ||
    ttlSeconds > MAX_TOKEN_TTL_SECONDS
  ) {
    return Response.json(
      { error: `ttlSeconds must be an integer between 1 and ${MAX_TOKEN_TTL_SECONDS}` },
      { status: 400 },
    )
  }

  const url = createShareLink({
    collection: 'pages',
    id,
    version: protection.version,
    secret: req.payload.secret,
    ttlSeconds,
    redeemUrl: `https://your.app/pages/${id}/preview`,
  })

  return Response.json({ url, expiresInSeconds: ttlSeconds })
}
```

Send `url` to the reviewer.

### Register the mint endpoint

The handler above does nothing until you expose it. Register it on the protected collection (`CollectionConfig.endpoints`), so it answers `POST /api/pages/:id/share/mint`:

```ts
// collections/Pages.ts
import type { CollectionConfig } from 'payload'
import { mintShareLink } from '../endpoints/mintShareLink'

export const Pages: CollectionConfig = {
  slug: 'pages',
  fields: [{ name: 'title', type: 'text' }],
  endpoints: [{ path: '/:id/share/mint', method: 'post', handler: mintShareLink }],
}
```

Run `npx payload generate:types` first so `doc.passwordProtection` in the handler typechecks. The plugin only adds the redeem endpoint (`enableShareLinks`); minting stays your code so you control who may do it. The doctor treats `/share/mint` like any other consumer endpoint and checks it (`C-MINT-AUTH`).

`shareLinkExpiration` on the plugin options is a **documented convention** for this mint code. `createShareLink` always requires `ttlSeconds` (a positive integer of at most 30 days); nothing reads `shareLinkExpiration` at runtime.

### Frontend redeem route

For a link in an email, `redeemUrl` should be a **frontend** route that calls `GET /api/.../share/redeem`, copies `Set-Cookie`, and redirects to the public page. If `redeemUrl` is the API redeem endpoint itself, the visitor only sees JSON `{ ok: true }`, which is fine for a server-side fetch but not for an emailed link. A Next.js route handler for the `redeemUrl` above:

```ts
// app/pages/[id]/preview/route.ts
import { NextResponse } from 'next/server'

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params
  const url = new URL(request.url)
  const token = url.searchParams.get('token')
  if (!token) {
    return NextResponse.json({ ok: false, error: 'Missing token' }, { status: 400 })
  }

  const redeemUrl = new URL(`/api/pages/${encodeURIComponent(id)}/share/redeem`, url.origin)
  redeemUrl.searchParams.set('token', token)
  // Redeem is a GET capability link: the plugin does not check Origin or Referer
  // on it (the signed token is the credential), so no extra headers are needed.
  const redeem = await fetch(redeemUrl, { redirect: 'manual' })
  if (!redeem.ok) {
    return NextResponse.json({ ok: false, error: 'Share link invalid or expired' }, { status: redeem.status })
  }

  const headers = new Headers({ 'Referrer-Policy': 'no-referrer' })
  const setCookie = redeem.headers.get('set-cookie')
  if (setCookie) headers.set('Set-Cookie', setCookie)
  return NextResponse.redirect(new URL(`/pages/${encodeURIComponent(id)}`, url.origin), {
    status: 302,
    headers,
  })
}
```

### Tokens in URLs

Redeem does not check `Origin`, so the token alone grants the cookie to whoever holds the link; that is why the lifetime and logging advice below matters.

The token travels in a **query string**, so it can end up in server and proxy logs, browser history and `Referer` headers. Treat a share link like a short-lived credential: keep `ttlSeconds` short, send `Referrer-Policy: no-referrer` on the redeem route (as above) and on the page it redirects to, redact `token` from access logs, and redirect immediately after redeeming so the token is not left in the address bar. Anyone who has the link can redeem it until it expires or the password changes.

**Working demo:** the repository's `dev/` sandbox mints via `POST /api/pages/:id/share/mint` and redeems through `/pages/:id/preview?token=...` (see `dev/README.md` in the repo).

## Redeem flow

```mermaid
sequenceDiagram
  participant Editor
  participant Visitor
  participant Redeem as GET share/redeem
  participant Gate as afterRead gate

  Editor->>Editor: createShareLink(...)
  Editor-->>Visitor: preview URL with token
  Visitor->>Redeem: GET .../share/redeem?token=
  Redeem->>Redeem: verifyShareToken
  Redeem-->>Visitor: 200 + Set-Cookie unlock
  Visitor->>Gate: subsequent reads with cookie
```

## Rules

| Rule | Detail |
| --- | --- |
| Token binds | `collection`, `id`, `version`, `exp`, and a purpose (`typ: 'share'`); a share token cannot be used as an unlock cookie |
| Cookie lifetime | Redeem sets an unlock cookie that expires exactly when the link does (`Max-Age` = remaining seconds) |
| Signing secret | `req.payload.secret`, never `config.secret` |
| Password change | Bumps version → old share tokens die |
| Who mints | Your trusted server / admin action — never the public |
| Not a password substitute | Still use unlock password for general visitors |

## Verify helper

```ts
import { verifyShareToken } from '@clearlyinnovative/payload-plugin-document-password'

const ok = verifyShareToken(token, payload.secret, {
  collection: 'pages',
  id: String(doc.id),
  version: doc.passwordProtection.version,
})
if (!ok) throw new Error('invalid or expired share token')
```

See [API → Share](/api/share).
