/**
 * A route that only forwards to the plugin's /share/redeem endpoint is not a
 * load path, but one that ALSO loads and returns a protected doc ungated is.
 */
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../../', import.meta.url))
let dir: string | undefined
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true })
  dir = undefined
})

function run(route: string): { out: string; status: number | null } {
  dir = mkdtempSync(join(tmpdir(), 'pp-doctor-redeem-'))
  cpSync(join(root, 'fixtures', 'doctor-consumer-good'), dir, { recursive: true })
  mkdirSync(join(dir, 'app/pages/[id]/preview'), { recursive: true })
  writeFileSync(join(dir, 'app/pages/[id]/preview/route.ts'), route)
  const r = spawnSync(process.execPath, [join(root, 'scripts', 'doctor.mjs'), '--project', dir], { encoding: 'utf8' })
  return { out: `${r.stdout}${r.stderr}`, status: r.status }
}

const redeem = `const r = await fetch(new URL(\`/api/pages/\${id}/share/redeem\`, origin), { redirect: 'manual' })`

describe('doctor: share redeem forwarding route', () => {
  it('forward-only route has no FAIL', () => {
    const { out, status } = run(`export async function GET(req: Request, ctx: any) {
  const { id } = await ctx.params
  const origin = new URL(req.url).origin
  ${redeem}
  return Response.redirect(new URL('/pages/' + id, origin), 302)
}`)
    expect(out.split('\n').filter((l) => l.startsWith('FAIL')), out).toEqual([])
    expect(status).toBe(0)
  })

  it('route that loads and returns a protected doc without the helper still FAILs even if it calls /share/redeem', () => {
    const { out, status } = run(`export async function GET(req: Request, ctx: any) {
  const { id } = await ctx.params
  const origin = new URL(req.url).origin
  ${redeem}
  const doc = await payload.findByID({ collection: 'pages', id })
  return Response.json(doc)
}`)
    expect(out).toMatch(/FAIL\s+C-UNGATED-PATH/)
    expect(out).toMatch(/FAIL\s+C-COL-INSECURE/)
    expect(status).not.toBe(0)
  })
})
