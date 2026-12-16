import { withPasswordGateByID } from '@clearlyinnovative/payload-plugin-document-password/next'
import { notFound } from 'next/navigation'
import { cookies } from 'next/headers'
import { NotFound, type Payload } from 'payload'

export async function loadPage(payload: Payload, id: string) {
  return withPasswordGateByID({
    payload,
    collection: 'pages',
    id,
    nextCookies: await cookies(),
  }).catch((error: unknown) => {
    if (error instanceof NotFound) notFound()
    throw error
  })
}
// guide/nextjs.md:106
