import { buildConfig } from 'payload'
import {
  documentPasswordPlugin,
} from '@clearlyinnovative/payload-plugin-document-password'
import { Pages } from './collections/Pages.js'

export default buildConfig({
  collections: [Pages],
  plugins: [
    documentPasswordPlugin({
      collections: ['pages'],
    }),
  ],
})
