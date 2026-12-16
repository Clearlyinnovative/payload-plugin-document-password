import { describe, expect, it } from 'vitest'
import {
  disallowedQueryMessage,
  firstDisallowedSortPath,
  firstDisallowedWherePath,
  isPublicQueryPath,
  toPublicFieldSet,
} from '../../src/internal/queryPolicy.js'
import { createJoinGuard, createProtectedPathResolver } from '../../src/hooks/relationalQueryGuard.js'
import { gateDocumentAfterRead } from '../../src/hooks/afterReadGate.js'
import { collectRequiredStubFields } from '../../src/internal/stubFields.js'

const pub = toPublicFieldSet(['slug'])

describe('isPublicQueryPath', () => {
  it.each(['id', 'createdAt', 'updatedAt', '_status', 'passwordProtection.enabled', 'slug', '-slug', 'slug.en'])(
    'allows doc path %s',
    (p) => expect(isPublicQueryPath(p, { publicFields: pub, versions: false })).toBe(true),
  )
  it.each(['title', 'body', 'passwordProtection.hash', 'passwordProtection.version', 'passwordProtection', 'a..b', '', 'views'])(
    'rejects doc path %s',
    (p) => expect(isPublicQueryPath(p, { publicFields: pub, versions: false })).toBe(false),
  )
  it.each(['parent', 'latest', 'autosave', 'id', 'createdAt', 'version._status', 'version.slug', 'version.passwordProtection.enabled'])(
    'allows version path %s',
    (p) => expect(isPublicQueryPath(p, { publicFields: pub, versions: true })).toBe(true),
  )
  it.each(['parent.body', 'version.body', 'version', 'slug', 'version.passwordProtection.hash', 'snapshot'])(
    'rejects version path %s',
    (p) => expect(isPublicQueryPath(p, { publicFields: pub, versions: true })).toBe(false),
  )
  it('auto mode reads real fields as doc paths only', () => {
    const fieldNames = new Set(['parent', 'title'])
    expect(isPublicQueryPath('parent', { publicFields: pub, versions: 'auto', fieldNames })).toBe(false)
    expect(isPublicQueryPath('parent', { publicFields: pub, versions: 'auto', fieldNames: new Set() })).toBe(true)
    expect(isPublicQueryPath('version.title', { publicFields: pub, versions: 'auto', fieldNames })).toBe(false)
    expect(isPublicQueryPath('version.slug', { publicFields: pub, versions: 'auto', fieldNames })).toBe(true)
  })
})

describe('double-underscore paths (Payload reads `__` as `.` on every transport)', () => {
  it('normalises before checking', () => {
    expect(isPublicQueryPath('passwordProtection__hash', { publicFields: pub, versions: false })).toBe(false)
    expect(isPublicQueryPath('passwordProtection__enabled', { publicFields: pub, versions: false })).toBe(true)
    expect(isPublicQueryPath('version__body', { publicFields: pub, versions: true })).toBe(false)
    const collections = [
      { slug: 'pages', fields: [{ name: 'body', type: 'text' }] },
      { slug: 'posts', fields: [{ name: 'page', type: 'relationship', relationTo: 'pages' }] },
    ]
    const resolve = createProtectedPathResolver(collections, new Set(['pages']))
    expect(resolve('posts', 'page__body')).toBe(true)
    expect(resolve('posts', '-page__id')).toBe(false)
  })
})

describe('where / sort walkers', () => {
  const allowed = (p: string) => isPublicQueryPath(p, { publicFields: pub, versions: false })
  it('finds nested offenders, including numeric-key and/or objects', () => {
    expect(firstDisallowedWherePath({ and: [{ or: [{ body: { like: 'x' } }] }] }, allowed)).toBe('body')
    expect(firstDisallowedWherePath({ or: { '25': { title: { equals: 'x' } } } }, allowed)).toBe('title')
    expect(firstDisallowedWherePath({ slug: { equals: 'x' }, id: { in: [1] } }, allowed)).toBeUndefined()
  })
  it('checks every sort token', () => {
    expect(firstDisallowedSortPath('-slug,title', allowed)).toBe('title')
    expect(firstDisallowedSortPath(['id', '-createdAt'], allowed)).toBeUndefined()
  })
  it('message names the path and nothing else', () => {
    expect(disallowedQueryMessage('body', 'where')).toContain('"body"')
  })
})

describe('createJoinGuard', () => {
  const collections = [
    { slug: 'pages', fields: [{ name: 'title', type: 'text' }, { name: 'slug', type: 'text' }, { name: 'tag', type: 'relationship', relationTo: 'tags' }] },
    { slug: 'tags', fields: [{ name: 'pagesJoin', type: 'join', collection: 'pages', on: 'tag' }, { name: 'g', type: 'group', fields: [{ name: 'j', type: 'join', collection: 'pages', on: 'tag' }] }] },
  ]
  const slugs = new Set(['pages'])
  const guard = createJoinGuard(collections, slugs, ['slug'], createProtectedPathResolver(collections, slugs, ['slug']))
  it('rejects join where/sort on non-public fields of a protected target', () => {
    expect(guard('tags', { pagesJoin: { where: { title: { like: 'x' } } } })).toEqual({ path: 'title', kind: 'where' })
    expect(guard('tags', { 'g.j': { sort: '-title' } })).toEqual({ path: 'title', kind: 'sort' })
  })
  it('allows public paths and unrelated joins', () => {
    expect(guard('tags', { pagesJoin: { where: { slug: { equals: 'x' } }, sort: 'id' } })).toBeUndefined()
    expect(guard('tags', undefined)).toBeUndefined()
    expect(guard('tags', false)).toBeUndefined()
  })
})

describe('version snapshots and stub shape', () => {
  const locked = { title: 'T', body: 'secret', slug: 's', passwordProtection: { enabled: true, hash: 'h', version: 1 } }
  it('stubs a locked version snapshot (no id) and ignores any unlock cookie', () => {
    const out = gateDocumentAfterRead({
      doc: locked as never,
      collection: 'pages',
      secret: 'x'.repeat(32),
      isVersion: true,
      publicFields: ['slug'],
      requiredStubFields: { pages: [{ name: 'title', empty: '' }] },
    })
    expect(out).toEqual({ passwordProtected: true, slug: 's', title: '' })
  })
  it('returns a full snapshot (hash stripped) for whitelisted readers', () => {
    const out = gateDocumentAfterRead({
      doc: locked as never,
      collection: 'pages',
      secret: 'x'.repeat(32),
      isVersion: true,
      whitelistUsers: () => true,
    })
    expect(out.body).toBe('secret')
    expect((out.passwordProtection as Record<string, unknown>).hash).toBeUndefined()
  })
  it('fails closed for a non-empty snapshot without a protection group', () => {
    const out = gateDocumentAfterRead({ doc: { body: 'x' } as never, collection: 'pages', secret: 'x'.repeat(32), isVersion: true })
    expect(out.passwordProtected).toBe(true)
    expect(out.body).not.toBe('x')
  })
  it('collectRequiredStubFields keeps only required strings/arrays, not public or optional ones', () => {
    expect(
      collectRequiredStubFields(
        [
          { name: 'title', type: 'text', required: true },
          { name: 'slug', type: 'text', required: true },
          { name: 'body', type: 'textarea' },
          { name: 'n', type: 'number', required: true },
          { name: 'items', type: 'array', required: true, fields: [] },
          { type: 'row', fields: [{ name: 'sub', type: 'email', required: true }] },
        ],
        ['slug'],
      ),
    ).toEqual([
      { name: 'title', empty: '' },
      { name: 'items', empty: [] },
      { name: 'sub', empty: '' },
    ])
  })
})
