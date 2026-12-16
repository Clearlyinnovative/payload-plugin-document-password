import { documentPasswordPlugin } from '@clearlyinnovative/payload-plugin-document-password'

documentPasswordPlugin({
  collections: ['pages'],
  trustedOrigins: ['https://your.app'],
})
// api/plugin.md:7
