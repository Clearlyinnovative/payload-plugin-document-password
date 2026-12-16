// app/pages/[id]/page.tsx
import { withPasswordGateByID } from '@clearlyinnovative/payload-plugin-document-password/next'
import config from '@payload-config'
import { notFound } from 'next/navigation'
import { cookies, headers } from 'next/headers'
import { getPayload, NotFound } from 'payload'
import { UnlockClient } from './UnlockClient' // see below

type Args = { params: Promise<{ id: string }> }

export default async function Page({ params }: Args) {
  const { id } = await params
  const payload = await getPayload({ config })
  // Logged-in admins/editors should not see "Locked" on the public page:
  const { user } = await payload.auth({ headers: await headers() })
  // A missing id makes Payload throw NotFound; turn only that into a 404.
  const doc = await withPasswordGateByID({
    payload,
    collection: 'pages',
    id,
    nextCookies: await cookies(),
    ...(user ? { user } : {}),
  }).catch((error: unknown) => {
    if (error instanceof NotFound) notFound()
    throw error // database outages and other errors must stay errors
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
// guide/nextjs.md:9
