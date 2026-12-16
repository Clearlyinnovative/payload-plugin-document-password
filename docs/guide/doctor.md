# Security doctor

`document-password-doctor` audits **your Payload app**, not this plugin package.

The doctor is a **heuristic aid, not proof**. It reads your source text; it cannot see runtime behaviour, and a clean run does not mean the app is safe. Comments and imports do not count as gating, each call site is checked on its own, and `const` slug aliases are resolved.

## What it does

1. Discovers collections passed to `documentPasswordPlugin({ collections })`
2. Locates those collection configs and reviews endpoints, afterRead, access, versions/drafts
3. Finds every load/return path for those secure docs (`find` / `findByID` / custom endpoints / public routes)
4. Fails if any path returns content without a **gated loader**

Accepted gated loaders (any one counts):

- `getPasswordGatedDoc`
- `gateDocumentAfterRead` / `gateDocumentsAfterRead` / `gateDocumentTree`
- `findPasswordGatedByID` / `findPasswordGated`
- `withPasswordGateByID` / `withPasswordGateFind`

## Commands

```bash
# Against a consumer app
npx document-password-doctor /path/to/your-payload-app

# From a checkout of the plugin repo
npm run doctor -- --project /path/to/your-payload-app
```

## Typical FAIL classes

| Finding | Fix |
| --- | --- |
| Public route returns `payload.findByID` raw | Use `findPasswordGatedByID` / `withPasswordGateByID` / `getPasswordGatedDoc` |
| Custom endpoint leaks locked body | Gate before `Response.json` |
| `Boolean(user)` unlock bypass | Use whitelist / `isPrivilegedUnlockUser` |
| `showHiddenFields: true` on public path | Remove — can expose hash |
| Reading `passwordProtection.hash` | Never expose hash to clients |
| `C-MINT-AUTH`: `createShareLink` without `isPrivilegedUnlockUser` | Guard the mint code with `isPrivilegedUnlockUser({ user: req.user })` |
| `C-INTERNAL-CONTEXT-PUBLIC`: internal context on a page/route without the privileged guard | Use a gated loader, or guard the route with `isPrivilegedUnlockUser` |
| `C-BOOL-USER`: `Boolean(user)` / `!!user` as a lock check | Use the whitelist / `isPrivilegedUnlockUser` |

Files that only forward to the plugin's `/unlock`, `/lock` or `/share/redeem` URLs (for example the Next route handler in the [share-links recipe](/recipes/share-links)) are not treated as load paths. Any Local API read of the protected collection in the same file is still audited, and consumer endpoints such as `/share/mint` are not exempt.

WARNs cover residual risks (media URLs, secret compromise, REST without `credentials: 'include'`).

The doctor ships in the package as `document-password-doctor` (`npx document-password-doctor .`). Repository maintainers can also run `npm run validate`, which runs plugin tests, typecheck, and doctor fixture controls.
