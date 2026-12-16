/**
 * Lists demo pages from the local Payload sandbox.
 */
import config from '@payload-config'
import { getPayload } from 'payload'
import React from 'react'

/**
 * Home page: links to seeded pages.
 *
 * @returns Page list.
 */
export default async function HomePage(): Promise<React.ReactElement> {
  const payload = await getPayload({ config })
  const pages = await payload.find({
    collection: 'pages',
    depth: 0,
    limit: 50,
    overrideAccess: true,
  })

  return (
    <div>
      <h1>Plugin sandbox</h1>
      <p>
        Admin: <code>dev@payloadcms.com</code> / <code>test</code>. Locked page password:{' '}
        <code>secret</code>.
      </p>
      <ul className="page-list">
        {pages.docs.map((page) => (
          <li key={String(page.id)}>
            <a href={`/pages/${page.id}`}>{String(page.title ?? page.id)}</a>
          </li>
        ))}
      </ul>
    </div>
  )
}
