import { findPasswordGatedByID } from '@clearlyinnovative/payload-plugin-document-password'
import { withPasswordGateByID } from '@clearlyinnovative/payload-plugin-document-password/next'
import { cookies } from 'next/headers'

// Portable (any runtime with a Cookie header):
const portable = await findPasswordGatedByID({
  payload,
  collection: 'pages',
  id,
  cookies: request.headers.get('cookie') ?? undefined,
})

// App Router RSC:
const gated = await withPasswordGateByID({
  payload,
  collection: 'pages',
  id,
  nextCookies: await cookies(),
})
// guide/nextjs.md:78
