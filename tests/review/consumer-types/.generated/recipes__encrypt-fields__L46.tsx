import { documentPasswordPlugin } from '@clearlyinnovative/payload-plugin-document-password'

documentPasswordPlugin({
  collections: ['pages'],
  trustedOrigins: ['https://your.app'],
  encryptFields: ['body', 'embargoNotes'],
})
// recipes/encrypt-fields.md:46
