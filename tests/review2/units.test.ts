/** Round-2 unit findings: L-3 (trustedOrigins), L-4 (integer TTL), M-4 (doctor vs docs recipe). */
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { documentPasswordPlugin } from '../../src/index.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const cfg = { collections: [{ slug: 'pages', fields: [] }] } as never

afterEach(() => vi.restoreAllMocks())

describe('L-3 trustedOrigins', () => {
  it('warns at init when trustedOrigins is empty (unlock would 403 forever)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    documentPasswordPlugin({ collections: ['pages'], trustedOrigins: [] })(cfg)
    expect(warn).toHaveBeenCalled()
    expect(String(warn.mock.calls[0]?.[0])).toMatch(/trustedOrigins/)
  })
  it('does not warn when trustedOrigins is set', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    documentPasswordPlugin({ collections: ['pages'], trustedOrigins: ['https://a.test'] })(cfg)
    expect(warn).not.toHaveBeenCalled()
  })
})

describe('L-4 integer TTLs', () => {
  it.each([1.5, 0, -1, Number.NaN])('tokenExpiration %s throws mentioning integer', (v) => {
    expect(() => documentPasswordPlugin({ collections: ['pages'], trustedOrigins: ['https://a.test'], tokenExpiration: v })).toThrow(/integer/)
  })
  it('shareLinkExpiration must also be a positive integer ≤ 30 days', () => {
    expect(() => documentPasswordPlugin({ collections: ['pages'], trustedOrigins: ['https://a.test'], shareLinkExpiration: 2.5 })).toThrow(/integer/)
    expect(() => documentPasswordPlugin({ collections: ['pages'], trustedOrigins: ['https://a.test'], shareLinkExpiration: 2_592_001 })).toThrow()
  })
})

describe('M-4 doctor accepts the documented share redeem route', () => {
  let dir: string | undefined
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true })
    dir = undefined
  })
  /** Extracts a fenced block whose first line is `// <path>` from a docs page. */
  const block = (page: string, path: string): string => {
    const md = readFileSync(join(root, 'docs', page), 'utf8')
    const re = new RegExp('```tsx?\\n// ' + path.replace(/[[\]/.]/g, (c) => `\\${c}`) + '\\n([\\s\\S]*?)\\n```')
    const m = re.exec(md)
    if (!m) throw new Error(`docs/${page} has no block headed // ${path}`)
    return m[1] ?? ''
  }
  it('docs route handler + mint endpoint registration produce no FAIL lines', () => {
    dir = mkdtempSync(join(tmpdir(), 'pp-doctor-r2-'))
    cpSync(join(root, 'fixtures', 'doctor-consumer-good'), dir, { recursive: true })
    const files: Record<string, string> = {
      'app/pages/[id]/preview/route.ts': block('recipes/share-links.md', 'app/pages/[id]/preview/route.ts'),
      'endpoints/mintShareLink.ts': block('recipes/share-links.md', 'endpoints/mintShareLink.ts'),
    }
    for (const [rel, body] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, rel)), { recursive: true })
      writeFileSync(join(dir, rel), body)
    }
    const r = spawnSync(process.execPath, [join(root, 'scripts', 'doctor.mjs'), '--project', dir], { encoding: 'utf8' })
    const out = `${r.stdout}${r.stderr}`
    expect(out.split('\n').filter((l) => l.startsWith('FAIL')), out).toEqual([])
    expect(r.status, out).toBe(0)
  })
  it('docs show how to register the mint endpoint on the collection', () => {
    const md = readFileSync(join(root, 'docs', 'recipes', 'share-links.md'), 'utf8')
    expect(md).toMatch(/endpoints:\s*\[\s*\{[^}]*handler:\s*mintShareLink/)
  })
})
