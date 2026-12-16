/**
 * Safe consumer fixture: gated Local API load for password-capable pages.
 */
import { getPasswordGatedDoc } from '@clearlyinnovative/payload-plugin-document-password'

/**
 * Public page loader that gates Local API results.
 *
 * @param {{ findByID: Function; secret: string }} payload
 * @param {string} id
 * @param {string | null} cookieHeader
 */
export async function loadPublicPage(payload, id, cookieHeader) {
  const doc = await payload.findByID({
    collection: 'pages',
    id,
    overrideAccess: false,
  })
  return getPasswordGatedDoc({
    doc,
    collection: 'pages',
    secret: payload.secret,
    cookies: cookieHeader ?? undefined,
  })
}
