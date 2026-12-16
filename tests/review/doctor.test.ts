/**
 * Review regression suite — doctor false negatives (MEDIUM-6) and the share
 * mint authorization recipe (HIGH-5). Each case copies the known-good fixture,
 * adds one file, and runs the real CLI.
 */
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const doctor = join(root, 'scripts/doctor.mjs')
const good = join(root, 'fixtures/doctor-consumer-good')
const dirs: string[] = []
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })))

/**
 * Runs the doctor on a copy of the good fixture plus extra files.
 *
 * @param files - Relative path → contents.
 */
function runWith(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'pp-doctor-'))
  dirs.push(dir)
  cpSync(good, dir, { recursive: true })
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true })
    writeFileSync(join(dir, rel), body)
  }
  const r = spawnSync(process.execPath, [doctor, dir], { encoding: 'utf8' })
  const out = `${r.stdout}${r.stderr}`
  return { status: r.status, out, fails: out.split('\n').filter((l) => l.startsWith('FAIL')) }
}

const head = `import config from '@payload-config'\nimport { getPayload } from 'payload'\n`
const page = (body: string, extra = '') =>
  `${head}${extra}export default async function P({ params }: any) {\n  const payload = await getPayload({ config })\n  const id = (await params).id\n${body}\n}\n`

describe('doctor positive control', () => {
  it('known-good fixture passes', () => {
    const r = runWith({})
    expect(r.status, r.out).toBe(0)
  })
  it('raw findByID on a public route fails (already detected)', () => {
    const r = runWith({
      'app/leak/[id]/page.tsx': page(`  const doc = await payload.findByID({ collection: 'pages', id })\n  return <p>{String(doc.title)}</p>`),
    })
    expect(r.status).not.toBe(0)
  })
})

describe('MEDIUM-6 doctor false negatives', () => {
  const cases: Record<string, string> = {
    'collection slug via constant': page(
      `  const doc = await payload.findByID({ collection: SLUG, id })\n  return <p>{String(doc.title)}</p>`,
      `const SLUG = 'pages' as const\n`,
    ),
    'helper only named in a comment': page(
      `  // uses findPasswordGatedByID\n  const doc = await payload.findByID({ collection: 'pages', id })\n  return <p>{String(doc.title)}</p>`,
    ),
    'helper imported but unused': page(
      `  void findPasswordGatedByID\n  const doc = await payload.findByID({ collection: 'pages', id })\n  return <p>{String(doc.title)}</p>`,
      `import { findPasswordGatedByID } from '@clearlyinnovative/payload-plugin-document-password'\n`,
    ),
    'internal context on a public route': page(
      `  const doc = await payload.findByID({ collection: 'pages', id, context: { [DOCUMENT_PASSWORD_INTERNAL_CONTEXT]: true } })\n  return <p>{String(doc.title)}</p>`,
      `import { DOCUMENT_PASSWORD_INTERNAL_CONTEXT } from '@clearlyinnovative/payload-plugin-document-password'\n`,
    ),
    'double-bang user bypass': page(
      `  const { user } = await payload.auth({ headers: new Headers() })\n  const doc = !!user ? await payload.findByID({ collection: 'pages', id }) : await findPasswordGatedByID({ payload: payload as any, collection: 'pages', id })\n  return <p>{String((doc as any).title)}</p>`,
      `import { findPasswordGatedByID } from '@clearlyinnovative/payload-plugin-document-password'\n`,
    ),
  }
  for (const [name, body] of Object.entries(cases)) {
    it(`fails: ${name}`, () => {
      const r = runWith({ 'app/leak/[id]/page.tsx': body })
      expect(r.status, r.out).not.toBe(0)
      expect(r.fails.length, r.out).toBeGreaterThan(0)
    })
  }
})

const mint = (guard: string, imports = '') => `import {
  createShareLink,
  DOCUMENT_PASSWORD_INTERNAL_CONTEXT,${imports}
} from '@clearlyinnovative/payload-plugin-document-password'
import type { PayloadHandler } from 'payload'

export const mintShareLink: PayloadHandler = async (req) => {
${guard}
  const id = String(req.routeParams?.id ?? '')
  const doc = await req.payload.findByID({
    collection: 'pages',
    id,
    overrideAccess: true,
    req,
    context: { [DOCUMENT_PASSWORD_INTERNAL_CONTEXT]: true },
  })
  const protection = doc.passwordProtection as { enabled?: boolean; version?: number } | undefined
  if (!protection?.enabled || typeof protection.version !== 'number') {
    return Response.json({ error: 'Document is not locked' }, { status: 400 })
  }
  const url = createShareLink({ collection: 'pages', id, version: protection.version, secret: req.payload.secret, ttlSeconds: 1800, redeemUrl: '/r' })
  return Response.json({ url })
}
`

describe('HIGH-5 share mint authorization', () => {
  it('fails when minting is guarded only by "any authenticated user"', () => {
    const r = runWith({
      'endpoints/mintShareLink.ts': mint(`  if (!req.user) {\n    return Response.json({ error: 'Unauthorized' }, { status: 401 })\n  }`),
    })
    expect(r.status, r.out).not.toBe(0)
  })
  it('passes when minting is guarded by isPrivilegedUnlockUser', () => {
    const r = runWith({
      'endpoints/mintShareLink.ts': mint(
        `  if (!(await isPrivilegedUnlockUser({ user: req.user }))) {\n    return Response.json({ error: 'Forbidden' }, { status: 403 })\n  }`,
        '\n  isPrivilegedUnlockUser,',
      ),
    })
    expect(r.fails, r.out).toEqual([])
  })
})
