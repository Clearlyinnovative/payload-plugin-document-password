# Fields

| Export | Role |
| --- | --- |
| `createPasswordProtectionFields(options?)` | Field group config (includes admin Field + Cell paths). `options.whitelistUsers` is the same predicate as the plugin option |
| `applyPasswordWrite(args)` | Hash / clear / version bump without Payload runtime |
| `canReadHashField()` | Always `false` — hash must not be readable |

## What the write path does

`passwordProtection.hash` and `passwordProtection.version` are **server-controlled**: values a client sends are ignored on REST, GraphQL, the admin and the Local API. Only an explicit `passwordProtection.password` changes protection.

| `passwordProtection.password` | Effect |
| --- | --- |
| non-empty string | Hash, enable, bump `version` |
| `""` or `null` | Clear hash, disable, bump `version` |
| omitted | Hash and version unchanged |

**Who may write a password.** Any create or update that includes `passwordProtection.password` (a value, `''` or `null`) requires a whitelisted user (the configured `whitelistUsers`, else the default policy). Anyone else gets **403 Forbidden** and no content is echoed. Trusted callers are the Local API with no `user`, or with `context: { documentPasswordInternal: true }`. Other field edits by non-whitelisted users are unaffected, so keep `access.update` on protected collections restricted to the people who should edit them.

Other rules:

- `enabled: true` **without a password** and with no stored hash is rejected with a 400 `ValidationError` (enabled requires a password).
- `enabled: false` **alone** is honoured only for whitelisted users (the configured `whitelistUsers`, otherwise `isPrivilegedUnlockUser`). A non-whitelisted save, for example the admin form fed a locked stub, cannot disable protection. Server code that needs to unlock a document permanently clears it with `password: ''`.
- Every protected collection also gets a virtual, read-only `passwordProtected` boolean (`false` on full documents, `true` on locked stubs). It can be selected in GraphQL and REST `select`.

## Lock a document from code

```ts
// `password` is a write-only input: the plugin hashes it, enables protection
// and bumps the version. It is never stored or returned.
await payload.update({
  collection: 'pages',
  id,
  data: { passwordProtection: { password: 'new-pass' } },
})

// Remove protection; bumps the version so old unlock cookies stop working.
await payload.update({
  collection: 'pages',
  id,
  data: { passwordProtection: { password: '' } },
})
```

## `applyPasswordWrite`

Pure helper behind the table above, usable in migrations when re-keying passwords from the old plugin (prefer the `payload.update` call above when you have a Payload instance).
