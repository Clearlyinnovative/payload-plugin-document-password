# Types

## From package root (`.`)

| Type | Purpose |
| --- | --- |
| `DocumentPasswordPluginOptions` | Plugin config |
| `PasswordProtectionStored` | `{ enabled, hash, version }` on a doc |
| `UnlockClaims` | Cookie/token claims |
| `PasswordProtectedStub` | `{ id, passwordProtected: true, ...publicFields }` plus `''` / `[]` for required text-like / array fields |
| `AfterReadGateArgs` / `AfterReadRequest` | Gate hook shapes |
| `MinimalConfig` | Config transform input |
| `BuildUnlockHandlerOptions` | Handler builder |
| `UnlockHandlerRequest` / `UnlockHandlerDoc` | Unlock handler IO |
| `RateLimiter` / `RedisLike` | Rate limit adapters |
| `PrivilegedUnlockUserArgs` | Argument of `isPrivilegedUnlockUser` (`doc` is optional, so `{ user: req.user }` is valid) |

## From helpers / Next (not on root)

| Type | Import from |
| --- | --- |
| `PasswordGatedPayload` | `@clearlyinnovative/payload-plugin-document-password/next` (the structural Payload shape the gated loaders accept) |
| `NextCookiesLike` | `@clearlyinnovative/payload-plugin-document-password/next` |

Field-level detail is in the JSDoc shipped in the package's `.d.ts` files; your editor shows it on hover.
