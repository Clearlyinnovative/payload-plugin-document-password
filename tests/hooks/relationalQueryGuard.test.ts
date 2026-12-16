import { describe, expect, it } from 'vitest'
import {
  createProtectedPathResolver,
  createRelationalQueryGuardHook,
} from '../../src/hooks/relationalQueryGuard.js'

const collections = [
  { slug: 'pages', fields: [{ name: 'title', type: 'text' }, { name: 'body', type: 'textarea' }] },
  { slug: 'media', fields: [{ name: 'alt', type: 'text' }] },
  {
    slug: 'authors',
    fields: [
      { name: 'name', type: 'text' },
      { name: 'favourite', type: 'relationship', relationTo: 'pages' },
    ],
  },
  {
    slug: 'posts',
    fields: [
      { name: 'title', type: 'text' },
      { name: 'page', type: 'relationship', relationTo: 'pages' },
      { name: 'poly', type: 'relationship', relationTo: ['pages', 'media'] },
      { name: 'meta', type: 'group', fields: [{ type: 'row', fields: [{ name: 'ref', type: 'relationship', relationTo: 'pages' }] }] },
      { name: 'items', type: 'array', fields: [{ name: 'ref', type: 'upload', relationTo: 'pages' }] },
      { name: 'layout', type: 'blocks', blocks: [{ fields: [{ name: 'ref', type: 'relationship', relationTo: 'pages' }] }] },
      { type: 'tabs', tabs: [{ name: 'seo', fields: [{ name: 'ref', type: 'relationship', relationTo: 'pages' }] }, { fields: [{ name: 'flat', type: 'relationship', relationTo: 'pages' }] }] },
      { name: 'author', type: 'relationship', relationTo: 'authors' },
      { name: 'cover', type: 'upload', relationTo: 'media' },
    ],
  },
  { slug: 'tags', fields: [{ name: 'pagesJoin', type: 'join', collection: 'pages', on: 'tag' }] },
]
const resolve = createProtectedPathResolver(collections, new Set(['pages']))
const resolveWithPublic = createProtectedPathResolver(collections, new Set(['pages']), ['title'])

describe('createProtectedPathResolver', () => {
  it.each([
    'page.body',
    'page.title',
    'poly.value.body',
    'meta.ref.body',
    'items.ref.body',
    'items.0.ref.body',
    'layout.ref.body',
    'seo.ref.body',
    'flat.body',
    'author.favourite.body',
  ])('flags %s', (path) => expect(resolve('posts', path)).toBe(true))
  it('allows traversal to publicFields of the protected collection only', () => {
    expect(resolveWithPublic('posts', 'page.title')).toBe(false)
    expect(resolveWithPublic('posts', 'page.body')).toBe(true)
    expect(resolveWithPublic('posts', 'page._status')).toBe(false)
  })
  it('flags join fields into a protected collection', () => expect(resolve('tags', 'pagesJoin.body')).toBe(true))
  it.each(['title', 'page', 'page.id', 'page.createdAt', 'page.passwordProtection.enabled', 'poly.relationTo', 'poly.value', 'author.name', 'cover.alt', 'nope.body'])(
    'allows %s',
    (path) => expect(resolve('posts', path)).toBe(false),
  )
})

describe('createRelationalQueryGuardHook', () => {
  const hook = createRelationalQueryGuardHook({ collection: 'posts', resolve })
  it('rejects unprivileged where/sort/field paths into protected content with a 400 naming the path only', async () => {
    const run = (args: Record<string, unknown>) => hook({ operation: 'find', args, req: { user: null } })
    const where = await run({ where: { or: [{ 'page.body': { like: 'SECRET-VALUE' } }] } }).catch((e: Error & { status?: number }) => e)
    expect(where).toBeInstanceOf(Error)
    expect((where as Error & { status: number }).status).toBe(400)
    expect((where as Error).message).toContain('page.body')
    expect((where as Error).message).not.toContain('SECRET-VALUE')
    await expect(run({ sort: '-page.body,title' })).rejects.toThrow(/page\.body/)
    await expect(run({ field: 'page.body' })).rejects.toThrow(/page\.body/)
  })
  it('allows paths that reach only public data', async () => {
    const args = { where: { 'page.id': { equals: 1 }, title: { equals: 't' } }, sort: '-page.createdAt,title' }
    expect(await hook({ operation: 'find', args, req: { user: null } })).toBeUndefined()
  })
  it('checks version-shaped paths as well (read covers findVersions)', async () => {
    await expect(hook({ operation: 'read', args: { where: { 'version.page.body': { like: 's' } } }, req: { user: null } })).rejects.toThrow(/page\.body/)
  })
  it('lets privileged users through', async () => {
    const args = { where: { 'page.body': { like: 's' } } }
    expect(await hook({ operation: 'find', args, req: { user: { id: 1, collection: 'users' } } })).toBeUndefined()
  })
  it('leaves internal-context reads alone', async () => {
    const args = { where: { 'page.body': { like: 's' } } }
    expect(await hook({ operation: 'find', args, context: { documentPasswordInternal: true } })).toBeUndefined()
    expect(args.where).toEqual({ 'page.body': { like: 's' } })
  })
  it('bulk writes: trusted server code (Local API, no user) is allowed, others rejected', async () => {
    const args = { where: { 'page.body': {} } }
    expect(await hook({ operation: 'update', args, req: { payloadAPI: 'local' } })).toBeUndefined()
    await expect(hook({ operation: 'update', args, req: { payloadAPI: 'REST', user: { id: 2 } } })).rejects.toThrow(/page\.body/)
  })
  it('ignores non-read operations such as create', async () => {
    expect(await hook({ operation: 'create', args: { where: { 'page.body': {} } } })).toBeUndefined()
  })
})
