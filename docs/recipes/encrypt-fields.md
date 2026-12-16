# Field encryption (`encryptFields`)

## Why

The gate stops **public API reads**. It does not stop someone with a DB dump, backup, or replica from reading locked copy as plaintext.

Use `encryptFields` when embargo or confidential string fields must stay ciphertext at rest until an unlocked / whitelisted read decrypts them for the response.

Skip it if you only need a public unlock wall — hashing + cookies already cover that.

## What it does

When a document is password-protected, listed **top-level string fields** are encrypted at rest with AES-GCM (keyed from `payload.secret`). Unlocked / whitelisted reads decrypt those fields for the response.

```mermaid
flowchart TB
  Save[Editor saves locked doc] --> Enc[beforeChange encrypts listed fields]
  Enc --> DB[(DB stores enc-v1$... ciphertext)]
  Read[Public read without unlock] --> Stub[Stub — no field values]
  Unlock[Valid unlock / whitelist] --> Dec[afterRead decrypts for response]
  Dec --> Full[Full doc with plaintext fields]
```

## Reading decrypted fields on the server

The collection `afterRead` hook decrypts for REST and GraphQL. For Local API / RSC reads use the gated loaders, which decrypt `encryptFields` for unlocked or whitelisted visitors and return the stub otherwise:

```ts
import { findPasswordGatedByID } from '@clearlyinnovative/payload-plugin-document-password'

const page = await findPasswordGatedByID({
  payload,
  collection: 'pages',
  id,
  cookies: request.headers.get('cookie') ?? undefined,
})
// page.body is plaintext when the visitor has unlocked or is whitelisted.
```

`withPasswordGateByID` / `withPasswordGateFind` from `/next` do the same with Next `cookies()`. If you use the lower-level `getPasswordGatedDoc` instead, pass `payload` (or `encryptFields` explicitly), otherwise it cannot see the plugin options and returns the stored ciphertext.

A field listed in `encryptFields` cannot also be in `publicFields`: public values are visible on locked stubs, which would defeat the encryption (init throws).

## Recipe

```ts
import { documentPasswordPlugin } from '@clearlyinnovative/payload-plugin-document-password'

documentPasswordPlugin({
  collections: ['pages'],
  trustedOrigins: ['https://your.app'],
  encryptFields: ['body', 'embargoNotes'],
})
```

Only **top-level string** fields are supported. Nested / rich-text / arrays are out of scope for this option.

## Existing documents and migrations

Encryption happens in `beforeChange`, so it only applies **on the next save** of a locked document. When you add `encryptFields` to a collection that already has locked documents, those documents stay plaintext in the database until they are re-saved. Re-save existing locked documents once as a migration:

```ts
import { DOCUMENT_PASSWORD_INTERNAL_CONTEXT } from '@clearlyinnovative/payload-plugin-document-password'
import type { Payload } from 'payload'

export async function encryptExistingLockedDocs(payload: Payload) {
  const locked = await payload.find({
    collection: 'pages',
    where: { 'passwordProtection.enabled': { equals: true } },
    pagination: false,
    overrideAccess: true,
    // Skip the afterRead stub so the stored values are visible.
    context: { [DOCUMENT_PASSWORD_INTERNAL_CONTEXT]: true },
  })
  for (const doc of locked.docs) {
    // Send the encrypted fields again: beforeChange encrypts the keys present in `data`.
    await payload.update({
      collection: 'pages',
      id: doc.id,
      data: { body: doc.body },
      overrideAccess: true,
    })
  }
}
```

The reverse also holds: turning protection off (or removing a field from `encryptFields`) does not rewrite stored ciphertext. Decrypt and re-save such documents yourself before removing the option, or the stored `enc-v1$...` values will be returned as-is.

## Ciphertext shape

Encrypted values use the prefix `enc-v1$`. Helpers:

| Export | Role |
| --- | --- |
| `isEncryptedFieldValue` | Detect ciphertext |
| `encryptFieldValue` / `decryptFieldValue` | Single field |
| `encryptDocumentFields` / `decryptDocumentFields` | Document walk for listed keys |

## Key management

| Topic | Guidance |
| --- | --- |
| Key material | Derived from Payload `secret` |
| Rotate `secret` | Existing ciphertext will not decrypt until you re-encrypt with a migration |
| Compromise | Treat as full data exposure for encrypted fields + forgeable unlock tokens |
| Non-goal | This is not a substitute for disk encryption or KMS for all PII |

## When to use

- Embargo copy that must not sit as plaintext in DB backups
- Extra defense if DB dumps leak

## When to skip

- You only need a public gate (hash + cookie is enough)
- Fields are not plain strings (Lexical JSON, uploads, etc.)

See [API → Crypto](/api/crypto) and [Security non-goals](/security/).
