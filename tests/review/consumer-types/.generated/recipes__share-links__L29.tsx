import { documentPasswordPlugin } from '@clearlyinnovative/payload-plugin-document-password'

documentPasswordPlugin({
  collections: ['pages'],
  trustedOrigins: ['https://your.app'],
  enableShareLinks: true,
  // Convention for your mint code, not auto-applied:
  shareLinkExpiration: 3600,
})
// recipes/share-links.md:29
