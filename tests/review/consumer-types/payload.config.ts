// Guide → Install "Minimal config" (verbatim, plus the db/secret a real app has)
import { buildConfig } from 'payload'
import { documentPasswordPlugin } from '@clearlyinnovative/payload-plugin-document-password'
import './payload-types'

export default buildConfig({
  secret: 'x',
  db: {} as never,
  collections: [
    {
      slug: 'pages',
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'body', type: 'textarea' },
      ],
    },
  ],
  plugins: [
    documentPasswordPlugin({
      collections: ['pages'],
      // Required when NODE_ENV=production — must match the exact browser
      // Origin (scheme + host + port), e.g. http://localhost:3000:
      trustedOrigins: ['https://your.app'],
    }),
  ],
})
