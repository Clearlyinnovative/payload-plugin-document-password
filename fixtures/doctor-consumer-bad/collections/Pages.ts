import type { CollectionConfig } from 'payload'
import type { PayloadRequest } from 'payload'

/**
 * Pages collection with an intentionally unsafe custom endpoint.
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
    },
  ],
  endpoints: [
    {
      path: '/:id/public-copy',
      method: 'get',
      /**
       * Returns the raw Local API document — bypasses password gate.
       */
      handler: async (req: PayloadRequest) => {
        const id = String(req.routeParams?.id ?? '')
        const doc = await req.payload.findByID({
          collection: 'pages',
          id,
        })
        return Response.json(doc)
      },
    },
  ],
}
