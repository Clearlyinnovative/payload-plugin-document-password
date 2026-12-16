import type { CollectionConfig } from 'payload'

/**
 * Example pages collection opted into document password protection.
 */
export const Pages: CollectionConfig = {
  slug: 'pages',
  access: {
    read: () => true,
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
    },
  ],
}
