# Plugin

## `documentPasswordPlugin(options)`

Transforms a Payload config: injects fields, `afterRead` gate, and unlock/lock (optional share) endpoints on each opted-in collection.

```ts
import { documentPasswordPlugin } from '@clearlyinnovative/payload-plugin-document-password'

documentPasswordPlugin({
  collections: ['pages'],
  trustedOrigins: ['https://your.app'],
})
```

See [Configuration](/guide/configuration) for the full options table (`DocumentPasswordPluginOptions`).

**Init-time validation.** The plugin throws on init for an unknown slug in `collections` (`documentPasswordPlugin: unknown collection "<slug>"`) and for a `tokenExpiration` or `shareLinkExpiration` that is not a positive integer of at most 30 days (`... must be a positive integer number of seconds no greater than 2592000`). A `publicFields` entry that contains a dot, names `passwordProtection` / `passwordProtected`, or also appears in `encryptFields` throws too.

**`trustedOrigins` is required** (the TypeScript type enforces it). An empty list logs a `console.warn` at init (`documentPasswordPlugin: trustedOrigins is empty — every unlock/lock request will be rejected with 403...`) and unlock and lock answer **403 in every `NODE_ENV`**; with `NODE_ENV=production` init throws instead. A missing or foreign `Origin` is refused too, unless a trusted `Referer` stands in for an absent `Origin`.

**Payload peer.** `payload` (`^3.0.0`) is a required peer dependency; `react` and `@payloadcms/ui` are optional peers.

## `DEFAULT_TOKEN_EXPIRATION`

`7200` (seconds). Used when `tokenExpiration` is omitted. The ceiling for any token lifetime is `MAX_TOKEN_TTL_SECONDS` (2592000, 30 days), also exported from the package root.

## `createAfterReadGateHook(args)`

Builds a collection `afterRead` hook that stubs locked docs unless unlock cookie / whitelist passes.

| Arg | Type | Notes |
| --- | --- | --- |
| `collection` | `string` | **Required.** Slug |
| `cookiePrefix` | `string` | **Required.** Usually `'payload-pp'` |
| `configSecret?` | `string` | Fallback when `req.payload.secret` is missing |
| `whitelistUsers?` | fn | Custom whitelist |
| `encryptFields?` | `string[]` | Decrypt on allowed reads |

## `buildUnlockHandler(options)` / `buildLockHandler(args)`

Lower-level HTTP handler builders used when you are not using the Payload endpoint injection. Prefer `createPayloadUnlockEndpoints` / plugin injection for normal apps.

Related: [Endpoints](/api/endpoints).
