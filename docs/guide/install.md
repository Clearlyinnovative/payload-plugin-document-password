# Install

Requires **Node.js 20+**, **Payload 3** (`payload` is a required peer dependency), and optionally `react` (for `/client`) and `@payloadcms/ui` (for `/admin`).

## Install the package

The package is **not published to npm yet** and the GitHub repository is private, so there is no `npm install github:...` route. Until it is published, install from a tarball (or a local path). From a checkout of the plugin repo:

```bash
npm install
npm pack   # builds dist from a clean state (prepack) and writes the tarball
```

Then, in your Payload app:

```bash
npm install ../payload-plugin-document-password/clearlyinnovative-payload-plugin-document-password-<version>.tgz
# or, for local iteration against the checkout:
npm install file:../payload-plugin-document-password
```

Once the package is published to npm this becomes:

```bash
# once published
npm install @clearlyinnovative/payload-plugin-document-password
```

The tarball contains `dist/`, `scripts/doctor.mjs`, `README.md`, `CHANGELOG.md`, `MIGRATION.md` and the MIT `LICENSE`. The documentation site is not shipped in the tarball; it lives in the repository (`npm run docs:dev`).

## Minimal config

```ts
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { buildConfig } from 'payload'
import { documentPasswordPlugin } from '@clearlyinnovative/payload-plugin-document-password'

export default buildConfig({
  secret: process.env.PAYLOAD_SECRET!,
  db: sqliteAdapter({ client: { url: process.env.DATABASE_URI! } }),
  collections: [
    {
      slug: 'pages',
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'body', type: 'textarea' },
      ],
    },
  ],
  plugins: [
    documentPasswordPlugin({
      collections: ['pages'],
      // Required in every environment — must match the exact browser
      // Origin (scheme + host + port), e.g. http://localhost:3000.
      // An empty list logs a warning at init and makes unlock and lock answer 403
      // (and throws when NODE_ENV=production).
      trustedOrigins: ['https://your.app'],
    }),
  ],
})
```

The plugin adds password-protection fields, an `afterRead` gate, and unlock/lock endpoint descriptors to each listed collection.

## Generate types and the import map

After adding the plugin run both generators:

```bash
npx payload generate:importmap   # lets admin load the plugin Field and Cell
npx payload generate:types       # adds passwordProtection and your slugs to payload-types.ts
```

Several samples in these docs (`doc.passwordProtection.version`, `collection: 'pages'`) only typecheck once the types are regenerated.

## How editors lock a document

1. Run `npx payload generate:importmap` once after install (so admin can load the plugin Field).
2. Open the document in the Payload admin UI.
3. Use the **Document password** panel: enable, set + confirm password, apply, then save the document.

Only that document is locked. Changing or clearing the password bumps a server-controlled version and invalidates existing unlock cookies for that document. To lock from code, see [Fields](/api/fields).

![Document password admin panel](/screenshots/admin-password-panel.png)

See [Admin UI](/recipes/admin) for customize and opt-out. In list views, enable the **Password Protection > Enabled** column via **Columns** to see the **Protected** badge.

## Agency first-pass checklist

1. `npm install` + add plugin with `collections` + `trustedOrigins`
2. `npx payload generate:importmap` and `npx payload generate:types`
3. Lock one document in admin (Document password panel → Apply → Save)
4. Public page: [end-to-end Next example](/guide/nextjs) (stub → UnlockForm → refresh)
5. `npx document-password-doctor .`
6. Production: HTTPS + Redis if multi-instance

## Production checklist

| Step | Why |
| --- | --- |
| Set `trustedOrigins` | Unlock/lock CSRF allow-list; **required in every environment** (empty list = 403) |
| HTTPS | Unlock cookies use `Secure` in production |
| Use gated helpers on public RSC paths | A raw Local API read cannot see the visitor's unlock cookie, and one made with a privileged user returns the full document |
| Do not cache gated routes at a CDN | Reads of protected collections send `Cache-Control: private, no-store` and `Vary: Cookie` |
| Add `publicFields` for any field you filter by (for example `slug`) | Public `where`/`sort` on other fields answers 400, see [Configuration](/guide/configuration#querying-protected-collections) |
| Restrict `access.update` on protected collections | Only whitelisted users can change passwords, but other edits follow your normal access rules |
| Run `document-password-doctor` | Catches ungated public load paths |
| Use Redis rate limiter if multi-instance | In-memory limiter is per process |

Continue with [Configuration](/guide/configuration) or [Unlock flow](/guide/unlock-flow).
