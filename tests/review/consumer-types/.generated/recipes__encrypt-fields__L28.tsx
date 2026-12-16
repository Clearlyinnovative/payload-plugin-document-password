import { findPasswordGatedByID } from '@clearlyinnovative/payload-plugin-document-password'

const page = await findPasswordGatedByID({
  payload,
  collection: 'pages',
  id,
  cookies: request.headers.get('cookie') ?? undefined,
})
// page.body is plaintext when the visitor has unlocked or is whitelisted.
// recipes/encrypt-fields.md:28
