/**
 * Demo-only: authenticated mint of a time-boxed share/preview URL.
 */
import {
  createShareLink,
  DOCUMENT_PASSWORD_INTERNAL_CONTEXT,
  isPrivilegedUnlockUser,
} from '@clearlyinnovative/payload-plugin-document-password'
import type { Endpoint } from 'payload'

/** Default share TTL for the sandbox (30 minutes). */
export const DEV_SHARE_TTL_SECONDS = 60 * 30

/**
 * Resolves the public origin for preview links.
 *
 * @returns Absolute origin without trailing slash.
 */
function publicOrigin(): string {
  const raw =
    process.env['NEXT_PUBLIC_SERVER_URL'] ?? 'http://localhost:3000'
  return raw.replace(/\/$/, '')
}

/**
 * POST /api/pages/:id/share/mint — admin-session required.
 * Returns a frontend preview URL that redeems the token and redirects.
 */
export const mintShareLinkEndpoint: Endpoint = {
  path: '/:id/share/mint',
  method: 'post',
  handler: async (req) => {
    // Any logged-in user is not enough: only privileged editors/admins may mint.
    if (!isPrivilegedUnlockUser({ user: req.user })) {
      return Response.json({ ok: false, error: 'Forbidden' }, { status: 403 })
    }

    const id = String(req.routeParams?.['id'] ?? '')
    if (id.length === 0) {
      return Response.json({ ok: false, error: 'Missing id' }, { status: 400 })
    }

    // Bypass afterRead stub so `passwordProtection.version` is visible.
    const doc = await req.payload.findByID({
      collection: 'pages',
      id,
      overrideAccess: true,
      req,
      context: { [DOCUMENT_PASSWORD_INTERNAL_CONTEXT]: true },
    })

    const protection = doc['passwordProtection'] as
      | { enabled?: boolean; version?: number }
      | undefined
    if (protection?.enabled !== true || typeof protection.version !== 'number') {
      return Response.json(
        { ok: false, error: 'Document is not locked' },
        { status: 400 },
      )
    }

    /**
     * Frontend preview route redeems against Payload and redirects to the page.
     * `createShareLink` appends `?token=…`.
     */
    const previewUrl = createShareLink({
      collection: 'pages',
      id,
      version: protection.version,
      secret: req.payload.secret,
      ttlSeconds: DEV_SHARE_TTL_SECONDS,
      redeemUrl: `${publicOrigin()}/pages/${id}/preview`,
    })

    return Response.json({
      ok: true,
      url: previewUrl,
      expiresInSeconds: DEV_SHARE_TTL_SECONDS,
    })
  },
}
