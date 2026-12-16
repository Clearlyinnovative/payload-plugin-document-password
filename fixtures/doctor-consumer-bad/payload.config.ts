import { buildConfig } from 'payload'
import { documentPasswordPlugin } from '@clearlyinnovative/payload-plugin-document-password'
import { Pages } from './collections/Pages.js'

export default buildConfig({
  collections: [Pages],
  plugins: [
    documentPasswordPlugin({
      collections: ['pages'],
      // Old failure mode: any logged-in user bypasses the gate
      whitelistUsers: ({ user }) => Boolean(user),
    }),
  ],
})
