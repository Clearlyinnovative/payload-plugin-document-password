# Introduction

`@clearlyinnovative/payload-plugin-document-password` adds **per-document** password protection to Payload CMS 3.

You opt collections in once. Editors lock **a specific document** by setting a password on that document in admin. Public reads of a locked document return a stub until the visitor unlocks.

This is **not** collection-wide protection. Unlocked documents in the same collection stay public.

## What you get

| Capability | How it shows up |
| --- | --- |
| Password at rest | Versioned scrypt hash — never plaintext |
| Unlock proof | HMAC-signed cookie bound to `collection`, `id`, `version`, `exp` |
| Public API gate | Collection `afterRead` stubs locked docs; unprivileged `where`/`sort` on protected collections is restricted to a small allowlist (400 otherwise) |
| Local API / RSC | `findPasswordGatedByID` / `withPasswordGateByID` |
| Browser unlock UI | `UnlockForm` / `useDocumentUnlock` |
| Consumer audit | `document-password-doctor` CLI |

## Known limits

Media and file URLs are not gated. Cross-collection population is gated by `afterRead`, but custom endpoints or hooks that use `overrideAccess` or the internal context are the host's responsibility. See [Security](/security/).

## Entry points

| Import | Purpose |
| --- | --- |
| `@clearlyinnovative/payload-plugin-document-password` | Plugin, helpers, crypto, rate limit, share |
| `.../client` | React unlock UI |
| `.../next` | App Router cookie helpers |
| `.../admin` | Admin Field + list badge (auto-registered) |

## Mental model

```mermaid
flowchart TB
  subgraph Collection opted in
    D1[Doc A — public]
    D2[Doc B — locked]
    D3[Doc C — public]
  end
  Visitor -->|findByID A| FullA[Full document]
  Visitor -->|findByID B without cookie| StubB["{ id, passwordProtected: true }"]
  Visitor -->|findByID B with valid cookie| FullB[Full document]
```

## Coming from `payload-plugin-password-protection@0.0.2`

This package does not read the old plugin's cookie or field format, so passwords must be set again. See [Migration](/migration) for the steps and [Security comparison](/security/comparison) for the controls this plugin adds.
