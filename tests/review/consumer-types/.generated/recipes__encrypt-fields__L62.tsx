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
// recipes/encrypt-fields.md:62
