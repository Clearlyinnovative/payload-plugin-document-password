import { describe, expect, it } from 'vitest'
import {
  documentPasswordPlugin,
  type AfterReadGateArgs,
  type MinimalConfig,
} from '../../src/index.js'

const SECRET = 'plugin-config-test-secret'

/**
 * Builds a minimal two-collection config for plugin injection tests.
 *
 * @returns Config with `posts` (opted-in) and `pages` (untouched).
 */
function baseConfig(): MinimalConfig {
  return {
    secret: SECRET,
    collections: [
      {
        slug: 'posts',
        fields: [
          { name: 'title', type: 'text', required: true },
          { name: 'body', type: 'textarea', required: true },
        ],
        hooks: {
          afterRead: [
            /**
             * Existing afterRead preserved by the plugin.
             *
             * @param args - Doc passthrough.
             * @returns The same doc.
             */
            (args: { doc: Record<string, unknown> }) => args.doc,
          ],
        },
        endpoints: [{ path: '/custom', method: 'get' }],
      },
      {
        slug: 'pages',
        fields: [{ name: 'slug', type: 'text' }],
        hooks: { afterRead: [] },
        endpoints: [],
      },
    ],
  }
}

/**
 * Plugin is typed as Payload `Plugin`; unit tests apply it to MinimalConfig.
 *
 * @param options - Plugin options.
 */
function asTransform(
  plugin: ReturnType<typeof documentPasswordPlugin>,
): (config: MinimalConfig) => MinimalConfig {
  return plugin as unknown as (config: MinimalConfig) => MinimalConfig
}

describe('documentPasswordPlugin config transform', () => {
  it('injects fields, hooks, and endpoints only into listed collections', () => {
    const transform = asTransform(documentPasswordPlugin({ collections: ['posts'], trustedOrigins: ['http://localhost:3000'] }))
    const next = transform(baseConfig())
    const posts = next.collections?.find((c) => c.slug === 'posts')
    const pages = next.collections?.find((c) => c.slug === 'pages')

    expect(posts).toBeDefined()
    expect(pages).toBeDefined()
    if (posts === undefined || pages === undefined) {
      return
    }

    const fieldNames = (posts.fields ?? []).map((f) => {
      if (f !== null && typeof f === 'object' && 'name' in f) {
        return (f as { name: string }).name
      }
      return null
    })
    expect(fieldNames).toContain('title')
    expect(fieldNames).toContain('passwordProtection')

    expect(Array.isArray(posts.hooks?.afterRead)).toBe(true)
    expect((posts.hooks?.afterRead ?? []).length).toBe(2)

    expect(Array.isArray(posts.endpoints)).toBe(true)
    const endpointPaths = (posts.endpoints ?? []).map((e) => {
      if (e !== null && typeof e === 'object' && 'path' in e) {
        return (e as { path: string }).path
      }
      return null
    })
    expect(endpointPaths).toContain('/custom')
    expect(endpointPaths).toContain('/:id/unlock')
    expect(endpointPaths).toContain('/:id/lock')
    const unlockEp = (posts.endpoints ?? []).find((e) => {
      return (
        e !== null &&
        typeof e === 'object' &&
        'path' in e &&
        (e as { path: string }).path.includes('unlock')
      )
    })
    expect(
      unlockEp !== null &&
        typeof unlockEp === 'object' &&
        'handler' in unlockEp &&
        typeof (unlockEp as { handler: unknown }).handler === 'function',
    ).toBe(true)

    // pages must remain untouched
    expect(pages.fields).toEqual([{ name: 'slug', type: 'text' }])
    expect(pages.hooks?.afterRead).toEqual([])
    expect(pages.endpoints).toEqual([])
  })

  it('afterRead from plugin stubs locked docs (direct hook call)', async () => {
    const transform = asTransform(documentPasswordPlugin({ collections: ['posts'], trustedOrigins: ['http://localhost:3000'] }))
    const next = transform(baseConfig())
    const posts = next.collections?.find((c) => c.slug === 'posts')
    expect(posts).toBeDefined()
    if (posts === undefined) {
      return
    }

    const afterReadHooks = posts.hooks?.afterRead ?? []
    const pluginHook = afterReadHooks[afterReadHooks.length - 1]
    expect(typeof pluginHook).toBe('function')
    if (typeof pluginHook !== 'function') {
      return
    }

    const lockedDoc = {
      id: 'doc-1',
      title: 'Secret',
      body: 'Hidden body',
      passwordProtection: {
        enabled: true,
        hash: 'scrypt-v1$dGVzdA==$dGVzdGhhc2g=',
        version: 1,
      },
    }

    const hookArgs: AfterReadGateArgs = {
      doc: lockedDoc,
      req: {
        headers: {
          get: () => null,
        },
        payload: { secret: SECRET },
        user: undefined,
      },
    }

    const gated = await (
      pluginHook as (args: AfterReadGateArgs) => Promise<Record<string, unknown>>
    )(hookArgs)

    expect(gated).toEqual({ id: 'doc-1', passwordProtected: true, title: '', body: '' })
    expect(JSON.stringify(gated)).not.toContain('scrypt-v1')
    expect(JSON.stringify(gated)).not.toContain('Hidden body')
  })

  it('does not auto-bypass when a random authenticated user is present', async () => {
    const transform = asTransform(documentPasswordPlugin({ collections: ['posts'], trustedOrigins: ['http://localhost:3000'] }))
    const next = transform(baseConfig())
    const posts = next.collections?.find((c) => c.slug === 'posts')
    const afterReadHooks = posts?.hooks?.afterRead ?? []
    const pluginHook = afterReadHooks[afterReadHooks.length - 1]
    expect(typeof pluginHook).toBe('function')
    if (typeof pluginHook !== 'function') {
      return
    }

    const gated = await (
      pluginHook as (args: AfterReadGateArgs) => Promise<Record<string, unknown>>
    )({
      doc: {
        id: 'doc-2',
        title: 'Nope',
        passwordProtection: {
          enabled: true,
          hash: 'scrypt-v1$abc$def',
          version: 1,
        },
      },
      req: {
        headers: { get: () => null },
        payload: { secret: SECRET },
        user: { id: 'visitor-1' },
      },
    })

    expect(gated).toEqual({ id: 'doc-2', passwordProtected: true, title: '', body: '' })
  })
})
