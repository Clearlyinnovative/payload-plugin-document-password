/**
 * Doctor must PASS/WARN (not FAIL) for documented share mint recipe.
 */
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { afterEach, describe, expect, it } from 'vitest'
import { fileURLToPath } from 'node:url'

const doctorPath = fileURLToPath(
  new URL('../../scripts/doctor.mjs', import.meta.url),
)

/** @type {string | undefined} */
let tempRoot: string | undefined

afterEach(() => {
  if (tempRoot !== undefined) {
    rmSync(tempRoot, { recursive: true, force: true })
    tempRoot = undefined
  }
})

describe('doctor share mint recipe', () => {
  it('PASS/WARN for the documented privileged mint recipe (internal context)', () => {
    tempRoot = mkdtempSync(join(tmpdir(), 'pp-doctor-mint-'))
    mkdirSync(join(tempRoot, 'src'), { recursive: true })
    writeFileSync(
      join(tempRoot, 'src', 'payload.config.ts'),
      `
import { buildConfig } from 'payload'
import { documentPasswordPlugin } from '@clearlyinnovative/payload-plugin-document-password'

export default buildConfig({
  plugins: [
    documentPasswordPlugin({ collections: ['pages'], enableShareLinks: true }),
  ],
  collections: [
    { slug: 'pages', fields: [{ name: 'title', type: 'text' }] },
  ],
})
`,
    )
    writeFileSync(
      join(tempRoot, 'src', 'mintShareLink.ts'),
      `
import {
  createShareLink,
  DOCUMENT_PASSWORD_INTERNAL_CONTEXT,
  isPrivilegedUnlockUser,
} from '@clearlyinnovative/payload-plugin-document-password'
import type { PayloadHandler } from 'payload'

/** Documented share mint recipe — trusted server only. */
export const mintShareLink: PayloadHandler = async (req) => {
  if (!isPrivilegedUnlockUser({ user: req.user })) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }
  const id = String(req.routeParams?.id ?? '')
  const doc = await req.payload.findByID({
    collection: 'pages',
    id,
    overrideAccess: true,
    req,
    context: { [DOCUMENT_PASSWORD_INTERNAL_CONTEXT]: true },
  })
  const protection = doc.passwordProtection as
    | { enabled?: boolean; version?: number }
    | undefined
  if (!protection?.enabled || typeof protection.version !== 'number') {
    return Response.json({ error: 'Document is not locked' }, { status: 400 })
  }
  const url = createShareLink({
    collection: 'pages',
    id,
    version: protection.version,
    secret: req.payload.secret,
    ttlSeconds: 1800,
    redeemUrl: \`https://your.app/api/pages/\${id}/share/redeem\`,
  })
  return Response.json({ url })
}
`,
    )

    const result = spawnSync(
      process.execPath,
      [doctorPath, '--project', tempRoot],
      { encoding: 'utf8' },
    )
    const out = `${result.stdout ?? ''}${result.stderr ?? ''}`

    // The documented (privileged-guard) recipe must produce no FAIL for the mint
    // file and no mint-authorization FAIL. (The fixture has no public read path,
    // so the app-wide C-NO-HELPER check is out of scope here.)
    expect(out).not.toMatch(/^FAIL[^\n]*mintShareLink/m)
    expect(out).not.toMatch(/^FAIL\s+C-MINT-AUTH/m)
    expect(out).not.toMatch(/^FAIL\s+C-INTERNAL-CONTEXT-PUBLIC/m)
    expect(out).not.toMatch(/FAIL[^\n]*C-SHOW-HIDDEN/)
    expect(out).not.toMatch(/FAIL[^\n]*C-OVERRIDE-TRUE[^\n]*mintShareLink/)
    expect(out).not.toMatch(/FAIL[^\n]*C-UNGATED-PATH[^\n]*mintShareLink/)
    // Accept PASS or WARN acknowledging internal context mint.
    expect(
      /PASS|WARN/.test(out) &&
        /DOCUMENT_PASSWORD_INTERNAL_CONTEXT|documentPasswordInternal|internal context|mint/i.test(
          out,
        ),
    ).toBe(true)
  })
})
