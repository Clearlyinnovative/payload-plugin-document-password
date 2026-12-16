#!/usr/bin/env node
/**
 * Runs the full Vitest suite and prints a decisive success marker on green.
 * Usage: node scripts/run-all-tests.mjs <success-marker> [vitest filters...]
 */
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const marker = process.argv[2] ?? 'all security tests passed'

const result = spawnSync(
  process.execPath,
  [path.join(root, 'node_modules/vitest/vitest.mjs'), 'run', ...process.argv.slice(3)],
  {
    cwd: root,
    encoding: 'utf8',
    env: process.env,
  },
)

const out = `${result.stdout ?? ''}${result.stderr ?? ''}`
process.stdout.write(out)

if (result.status !== 0) {
  process.exit(result.status ?? 1)
}

console.log(marker)
