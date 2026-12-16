# Plugin sandbox (`dev/`)

Local Payload 3 + Next.js app that exercises `@clearlyinnovative/payload-plugin-document-password` the way a consumer app should.

This is the official plugin-template `dev/` pattern: plugin code lives in `../src`; this folder only hosts the demo app.

## Quick start

From the **package root** (not this folder):

```bash
npm install
cp dev/.env.example dev/.env
npm run generate:importmap
npm run dev
```

| URL | What |
| --- | --- |
| http://localhost:3000 | Frontend demo |
| http://localhost:3000/admin | Payload admin |

**Admin login:** `dev@payloadcms.com` / `test`  
**Seeded locked page password:** `secret`

## What this sandbox demonstrates

| Flow | How to try it |
| --- | --- |
| Plugin install + `trustedOrigins` | `dev/payload.config.ts` |
| Admin lock UI (auto Field) | Admin → Pages → open a doc → **Document password** panel → Apply → Save |
| Public gate + unlock | Open a locked page on the frontend → enter `secret` → page refreshes with full body |
| Share link mint + redeem | Log in to Admin in the same browser → on a locked page click **Mint preview link** → open the URL in a private window |
| Gated Local API / RSC | `app/(frontend)/pages/[id]/page.tsx` uses `withPasswordGateByID` |

## Share link demo (end-to-end)

1. Ensure the page is password-protected in admin.
2. Stay logged into Admin (session cookie in this browser).
3. Open the public page (`/pages/:id`) and click **Mint preview link**.
4. That calls `POST /api/pages/:id/share/mint` (see `endpoints/mintShareLink.ts`).
5. Open the returned URL (or copy into another browser). It hits `/pages/:id/preview?token=…`, which redeems via `GET /api/pages/:id/share/redeem`, sets the unlock cookie, and redirects to the unlocked page.

Mint requires an authenticated Payload user. Redeem does not.

## Layout

```text
dev/
  payload.config.ts          Plugin + pages collection + mint endpoint
  seed.ts                    Admin user + public + locked pages
  endpoints/mintShareLink.ts Trusted mint helper (createShareLink)
  app/(frontend)/            Public UI (list, gated page, unlock, mint, preview)
  app/(payload)/             Payload admin + REST/GraphQL routes
  README.md                  This file
```

## Scripts (from package root)

| Script | Purpose |
| --- | --- |
| `npm run dev` | Next sandbox on port 3000 |
| `npm run generate:importmap` | Refresh admin import map for plugin Field/Cell |
| `npm run generate:types` | Payload types → `dev/payload-types.ts` |

## Not included here (see docs recipes)

- Redis rate limiter
- `encryptFields` at-rest encryption
- Running `document-password-doctor` against a separate consumer app

## Env

Copy `.env.example` → `.env`:

- `PAYLOAD_SECRET` — signs unlock/share tokens
- `DATABASE_URL` — SQLite file (default `file:./document-password.db`)
- `NEXT_PUBLIC_SERVER_URL` — origin for share preview URLs and `trustedOrigins` (default `http://localhost:3000`)
