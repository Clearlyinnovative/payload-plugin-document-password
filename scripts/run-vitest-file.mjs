#!/usr/bin/env node
/**
 * Runs a single Vitest file and prints a decisive success marker on green.
 * Usage: node scripts/run-vitest-file.mjs <relative-test-file> <success-marker>
 */
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const testFile = process.argv[2]
const marker = process.argv[3]

if (!testFile || !marker) {
  console.error('usage: node scripts/run-vitest-file.mjs <test-file> <success-marker>')
  process.exit(2)
}

const result = spawnSync(
  process.execPath,
  [path.join(root, 'node_modules/vitest/vitest.mjs'), 'run', testFile],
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
