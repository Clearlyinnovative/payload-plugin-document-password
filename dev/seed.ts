/**
 * Seeds a login user plus sample locked/unlocked pages for local demos.
 */
import type { Payload } from 'payload'

import { devUser } from './helpers/credentials.js'

/**
 * Creates demo data when the database is empty.
 *
 * @param payload - Payload instance.
 */
export const seed = async (payload: Payload): Promise<void> => {
  const { totalDocs: userCount } = await payload.count({
    collection: 'users',
    where: {
      email: {
        equals: devUser.email,
      },
    },
  })

  if (!userCount) {
    await payload.create({
      collection: 'users',
      data: devUser,
    })
  }

  const { totalDocs: pageCount } = await payload.count({
    collection: 'pages',
  })

  if (pageCount > 0) {
    return
  }

  await payload.create({
    collection: 'pages',
    data: {
      title: 'Public page',
      body: 'Anyone can read this page.',
    },
    overrideAccess: true,
  })

  await payload.create({
    collection: 'pages',
    data: {
      title: 'Embargoed launch',
      body: 'Top secret copy — only after unlock.',
      passwordProtection: {
        enabled: true,
        password: 'secret',
      },
    },
    overrideAccess: true,
  })
}
