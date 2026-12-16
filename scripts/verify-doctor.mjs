#!/usr/bin/env node
/**
 * Validates consumer doctor against known-good and known-bad app fixtures.
 */
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const doctor = path.join(root, 'scripts/doctor.mjs')

/**
 * @param {string[]} args
 */
function runDoctor(args) {
  const result = spawnSync(process.execPath, [doctor, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: process.env,
  })
  return {
    status: result.status ?? 1,
    out: `${result.stdout ?? ''}${result.stderr ?? ''}`,
  }
}

const missing = runDoctor([])
if (missing.status === 0) {
  console.error('expected doctor without app root to fail')
  process.exit(1)
}

const selfTarget = runDoctor(['--project', root])
if (selfTarget.status === 0 || !selfTarget.out.includes('C-WRONG-TARGET')) {
  console.error('expected C-WRONG-TARGET for plugin package')
  console.error(selfTarget.out)
  process.exit(1)
}

const bad = runDoctor([
  '--project',
  path.join(root, 'fixtures/doctor-consumer-bad'),
])
if (bad.status === 0) {
  console.error('expected bad consumer fixture to FAIL')
  console.error(bad.out)
  process.exit(1)
}
for (const id of [
  'C-UNGATED-PATH',
  'C-NO-HELPER',
  'C-BOOL-USER',
  'C-COL-ENDPOINT',
  'C-COL-FOUND',
]) {
  if (!bad.out.includes(id)) {
    console.error(`expected bad fixture output to include ${id}`)
    console.error(bad.out)
    process.exit(1)
  }
}

const good = runDoctor([
  '--project',
  path.join(root, 'fixtures/doctor-consumer-good'),
])
if (good.status !== 0 || !good.out.includes('doctor passed')) {
  console.error('expected good consumer fixture to pass')
  console.error(good.out)
  process.exit(1)
}
for (const id of [
  'C-COLLECTIONS',
  'C-COL-FOUND',
  'C-HELPER',
  'C-GATED-PATH',
  'C-COL-SECURE-PATHS',
  'C-PLUGIN-REGISTERED',
]) {
  if (!good.out.includes(id)) {
    console.error(`expected good fixture output to include ${id}`)
    console.error(good.out)
    process.exit(1)
  }
}

console.log('doctor verification passed')
