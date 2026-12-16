#!/usr/bin/env node
/**
 * Runs TypeScript noEmit check and prints a decisive success marker on green.
 */
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const marker = process.argv[2] ?? 'typecheck passed'

const result = spawnSync(
  process.execPath,
  [path.join(root, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.json', '--noEmit'],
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
