# API reference

Public surface of `@clearlyinnovative/payload-plugin-document-password` and subpath exports.

## Packages

| Entry | Import path |
| --- | --- |
| Core | `@clearlyinnovative/payload-plugin-document-password` |
| Client | `@clearlyinnovative/payload-plugin-document-password/client` |
| Next | `@clearlyinnovative/payload-plugin-document-password/next` |
| Admin | `@clearlyinnovative/payload-plugin-document-password/admin` |
| CLI | `document-password-doctor` (bin) |

## Export map

```mermaid
flowchart TB
  Root[.] --> Plugin[documentPasswordPlugin]
  Root --> Helpers[getPasswordGatedDoc / findPasswordGated*]
  Root --> Gate[gateDocument* / hasValidUnlock]
  Root --> Crypto[hash / token / fieldCrypto]
  Root --> RL[createRedisRateLimiter / createMemoryRateLimiter]
  Root --> Share[createShareLink / verifyShareToken]
  Client[./client] --> UI[UnlockForm / useDocumentUnlock]
  Next[./next] --> WP[withPasswordGateByID / Find]
  Admin[./admin] --> AD[PasswordProtectionField / Cell / Badge]
```

## Sections

| Section | Contents |
| --- | --- |
| [Plugin](/api/plugin) | `documentPasswordPlugin`, hook/handler builders |
| [Helpers & gate](/api/helpers) | Gated loaders, afterRead helpers, whitelist |
| [Endpoints](/api/endpoints) | Unlock/lock handlers and Payload endpoint factories |
| [Crypto & cookies](/api/crypto) | Hash, HMAC token, Set-Cookie, field crypto |
| [Rate limit](/api/rate-limit) | Memory + Redis adapters |
| [Share](/api/share) | Share link mint/verify |
| [Fields](/api/fields) | Password field group + write helpers |
| [Client](/api/client) | React unlock UI |
| [Next](/api/next) | App Router helpers |
| [Admin](/api/admin) | Admin components |
| [Types](/api/types) | Shared TypeScript contracts |

Internal `assert*` helpers (and the purpose-token internals behind unlock/share tokens) are **not** part of the supported public API. The root entry also exports the constant `MAX_TOKEN_TTL_SECONDS` (30 days).
