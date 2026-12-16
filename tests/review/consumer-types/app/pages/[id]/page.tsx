// Guide → Next.js "End-to-end public page" (verbatim)
import { withPasswordGateByID } from '@clearlyinnovative/payload-plugin-document-password/next'
import config from '@payload-config'
import { cookies, headers } from 'next/headers'
import { getPayload } from 'payload'
import { UnlockClient } from './UnlockClient'

type Args = { params: Promise<{ id: string }> }

export default async function Page({ params }: Args) {
  const { id } = await params
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  const doc = await withPasswordGateByID({
    payload,
    collection: 'pages',
    id,
    nextCookies: await cookies(),
    ...(user ? { user } : {}),
  })

  if (doc.passwordProtected === true) {
    return (
      <div>
        <h1>Locked</h1>
        <UnlockClient collection="pages" id={id} />
      </div>
    )
  }

  return (
    <article>
      <h1>{String(doc.title ?? id)}</h1>
      <p>{String(doc.body ?? '')}</p>
    </article>
  )
}
