// Recipes → Share links "Mint a link" with the privileged guard the docs must show
import {
  createShareLink,
  DOCUMENT_PASSWORD_INTERNAL_CONTEXT,
  isPrivilegedUnlockUser,
} from '@clearlyinnovative/payload-plugin-document-password'
import type { PayloadHandler } from 'payload'

export const mintShareLink: PayloadHandler = async (req) => {
  if (!isPrivilegedUnlockUser({ user: req.user })) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }
  const id = String(req.routeParams?.id ?? '')
  const doc = await req.payload.findByID({
    collection: 'pages',
    id,
    overrideAccess: true,
    req,
    context: { [DOCUMENT_PASSWORD_INTERNAL_CONTEXT]: true },
  })
  const protection = doc.passwordProtection as { enabled?: boolean; version?: number } | undefined
  if (!protection?.enabled || typeof protection.version !== 'number') {
    return Response.json({ error: 'Document is not locked' }, { status: 400 })
  }
  const url = createShareLink({
    collection: 'pages',
    id,
    version: protection.version,
    secret: req.payload.secret,
    ttlSeconds: 1800,
    redeemUrl: `https://your.app/pages/${id}/preview`,
  })
  return Response.json({ url, expiresInSeconds: 1800 })
}
