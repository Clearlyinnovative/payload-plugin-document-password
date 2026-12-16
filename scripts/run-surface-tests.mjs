#!/usr/bin/env node
/**
 * Runs fields/endpoints/hooks/helpers Vitest suites and prints a success marker.
 */
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const marker = process.argv[2] ?? 'surface tests passed'

const result = spawnSync(
  process.execPath,
  [
    path.join(root, 'node_modules/vitest/vitest.mjs'),
    'run',
    'tests/fields',
    'tests/endpoints',
    'tests/hooks',
    'tests/helpers',
  ],
  { cwd: root, encoding: 'utf8', env: process.env },
)

process.stdout.write(`${result.stdout ?? ''}${result.stderr ?? ''}`)
if (result.status !== 0) {
  process.exit(result.status ?? 1)
}
console.log(marker)
