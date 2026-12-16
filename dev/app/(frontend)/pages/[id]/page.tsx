/**
 * Public page view that demonstrates password-gated Local API reads.
 */
import { withPasswordGateByID } from '@clearlyinnovative/payload-plugin-document-password/next'
import config from '@payload-config'
import { cookies, headers } from 'next/headers'
import { getPayload } from 'payload'
import React from 'react'

import { ShareMintClient } from './ShareMintClient.js'
import { UnlockClient } from './UnlockClient.js'

type Args = {
  params: Promise<{ id: string }>
}

/**
 * Loads one page through the gated helper and shows unlock UI when stubbed.
 *
 * @param props - Route params.
 * @returns Page content or unlock form.
 */
export default async function PageById({ params }: Args): Promise<React.ReactElement> {
  const { id } = await params
  const payload = await getPayload({ config })
  const nextCookies = await cookies()
  /** Whitelist logged-in admin/editor so the public page is not "Locked" for them. */
  const { user } = await payload.auth({ headers: await headers() })
  const doc = await withPasswordGateByID({
    payload,
    collection: 'pages',
    id,
    nextCookies,
    ...(user ? { user } : {}),
  })

  const locked = doc['passwordProtected'] === true

  if (locked) {
    return (
      <div>
        <h1>Locked document</h1>
        <p className="locked-note">
          This page is password-protected. Enter <code>secret</code> to unlock the seeded embargo
          page.
        </p>
        <UnlockClient collection="pages" id={id} />
        <ShareMintClient id={id} />
      </div>
    )
  }

  return (
    <article>
      <h1>{String(doc['title'] ?? id)}</h1>
      <p>{String(doc['body'] ?? '')}</p>
      <ShareMintClient id={id} />
    </article>
  )
}
