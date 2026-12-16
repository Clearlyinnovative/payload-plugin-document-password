import { withPasswordGateByID } from '@clearlyinnovative/payload-plugin-document-password/next'
import { cookies } from 'next/headers'

const doc = await withPasswordGateByID({
  payload,
  collection: 'pages',
  id,
  nextCookies: await cookies(),
})
// api/next.md:11
