// collections/Pages.ts
import type { CollectionConfig } from 'payload'
import { mintShareLink } from '../endpoints/mintShareLink'

export const Pages: CollectionConfig = {
  slug: 'pages',
  fields: [{ name: 'title', type: 'text' }],
  endpoints: [{ path: '/:id/share/mint', method: 'post', handler: mintShareLink }],
}
// recipes/share-links.md:118
