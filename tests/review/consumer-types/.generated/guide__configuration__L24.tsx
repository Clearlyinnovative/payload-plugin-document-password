import {
  createWhitelistUsers,
  documentPasswordPlugin,
} from '@clearlyinnovative/payload-plugin-document-password'

documentPasswordPlugin({
  collections: ['pages'],
  trustedOrigins: ['https://your.app'],
  whitelistUsers: createWhitelistUsers(({ user }) =>
    Boolean(user && (user as { roles?: string[] }).roles?.includes('editor')),
  ),
})
// guide/configuration.md:24
