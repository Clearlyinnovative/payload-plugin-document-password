# Crypto & cookies

## Password hashing

| Export | Role |
| --- | --- |
| `HASH_SCHEME_PREFIX` | `'scrypt-v1'` |
| `hashPassword(password)` | Async scrypt encode |
| `verifyPassword(password, encoded)` | Async verify |
| `isHashedSecret(value)` | Detect encoded hash |

## Unlock tokens

<!-- docs-sample: signature -->
```ts
createUnlockToken(
  { collection, id, version },
  secret,
  ttlSeconds,
  nowSeconds?, // optional, for tests
): string

verifyUnlockToken(
  token,
  secret,
  { collection, id, version },
  nowSeconds?,
): boolean

getUnlockCookieName(prefix, collection, id): string
```

`verifyUnlockToken` returns **`true` / `false`** (not claims). Claims shape is `UnlockClaims` in [Types](/api/types).

Rules enforced by the token layer:

- `ttlSeconds` must be a positive integer of at most `MAX_TOKEN_TTL_SECONDS` (2592000, 30 days; exported from the root entry).
- Tokens carry a purpose: unlock cookies are `typ: 'unlock'`, share links are `typ: 'share'`. The two are not interchangeable, so a share token cannot be used as an unlock cookie or the reverse.
- Signatures must be canonical base64url; malleable spellings of a valid signature are rejected.
- Cookie names are `payload-pp.<collection>.<canonicalId>` (via `getUnlockCookieName`).
- **Breaking:** unlock cookies issued before 0.1.1 lack the purpose claim and are rejected once; visitors re-enter the password.

## Set-Cookie helpers

| Export | Role |
| --- | --- |
| `buildUnlockCookieOptions({ ttlSeconds, domain?, ... })` | HttpOnly / SameSite / Secure / optional Domain |
| `formatUnlockSetCookieHeader(name, value, options)` | `Set-Cookie` for unlock |
| `formatClearUnlockSetCookieHeader(name, options?)` | Clear cookie; `options` is optional |

## Field encryption

| Export | Role |
| --- | --- |
| `FIELD_CRYPTO_PREFIX` | `'enc-v1$'` |
| `isEncryptedFieldValue` | Detect |
| `encryptFieldValue` / `decryptFieldValue` | Single string |
| `encryptDocumentFields` / `decryptDocumentFields` | Listed top-level keys |

Recipe: [Field encryption](/recipes/encrypt-fields).
