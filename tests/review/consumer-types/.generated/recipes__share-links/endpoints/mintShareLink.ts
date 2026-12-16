// endpoints/mintShareLink.ts
import {
  createShareLink,
  DOCUMENT_PASSWORD_INTERNAL_CONTEXT,
  isPrivilegedUnlockUser,
  MAX_TOKEN_TTL_SECONDS,
} from '@clearlyinnovative/payload-plugin-document-password'
import type { PayloadHandler } from 'payload'

/** Example: admin-only custom endpoint that returns a preview URL. */
export const mintShareLink: PayloadHandler = async (req) => {
  if (!isPrivilegedUnlockUser({ user: req.user })) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }

  const id = String(req.routeParams?.id ?? '')
  // Must bypass the afterRead stub, otherwise you only see `passwordProtected: true`
  // and mint fails with "Document is not locked". No showHiddenFields needed.
  const doc = await req.payload.findByID({
    collection: 'pages',
    id,
    overrideAccess: true,
    req,
    context: { [DOCUMENT_PASSWORD_INTERNAL_CONTEXT]: true },
  })

  const protection = doc.passwordProtection as
    | { enabled?: boolean; version?: number }
    | undefined
  if (!protection?.enabled || typeof protection.version !== 'number') {
    return Response.json({ error: 'Document is not locked' }, { status: 400 })
  }

  // Validate the caller's ttl: createShareLink throws on anything that is not a
  // positive integer of at most 30 days, which would surface as a raw 500.
  const body = (await req.json?.().catch(() => undefined)) as
    | { ttlSeconds?: unknown }
    | undefined
  const ttlSeconds = body?.ttlSeconds ?? 60 * 30
  if (
    typeof ttlSeconds !== 'number' ||
    !Number.isInteger(ttlSeconds) ||
    ttlSeconds < 1 ||
    ttlSeconds > MAX_TOKEN_TTL_SECONDS
  ) {
    return Response.json(
      { error: `ttlSeconds must be an integer between 1 and ${MAX_TOKEN_TTL_SECONDS}` },
      { status: 400 },
    )
  }

  const url = createShareLink({
    collection: 'pages',
    id,
    version: protection.version,
    secret: req.payload.secret,
    ttlSeconds,
    redeemUrl: `https://your.app/pages/${id}/preview`,
  })

  return Response.json({ url, expiresInSeconds: ttlSeconds })
}
// recipes/share-links.md:47
