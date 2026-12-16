import { documentPasswordPlugin } from '@clearlyinnovative/payload-plugin-document-password'

documentPasswordPlugin({
  collections: ['pages'],
  trustedOrigins: ['https://your.app'],
  // Anyone can filter by slug, and the slug stays visible on locked stubs.
  publicFields: ['slug'],
})
// guide/configuration.md:56
