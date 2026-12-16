import { verifyShareToken } from '@clearlyinnovative/payload-plugin-document-password'

const ok = verifyShareToken(token, payload.secret, {
  collection: 'pages',
  id: String(doc.id),
  version: doc.passwordProtection.version,
})
if (!ok) throw new Error('invalid or expired share token')
// recipes/share-links.md:210
