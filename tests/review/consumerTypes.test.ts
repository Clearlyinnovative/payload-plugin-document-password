/**
 * HIGH-4: the docs' samples must typecheck in a create-payload-app style
 * project (generated slug types, moduleResolution bundler) against the BUILT
 * package exports — the same thing `next build` checks.
 */
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

describe('HIGH-4 consumer typecheck', () => {
  it('build then tsc over tests/review/consumer-types succeeds', () => {
    const build = spawnSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.build.json'], { cwd: root, encoding: 'utf8' })
    expect(build.status, `${build.stdout}${build.stderr}`).toBe(0)
    const tsc = spawnSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '-p', 'tests/review/consumer-types/tsconfig.json'], { cwd: root, encoding: 'utf8' })
    expect(tsc.status, `${tsc.stdout}${tsc.stderr}`).toBe(0)
  }, 240_000)
})
