#!/usr/bin/env node
/**
 * Runs one Vitest file and asserts that every test whose full name matches the
 * given pattern passed (and that at least one matched). Other tests in the file
 * are reported but do not decide the outcome.
 * Usage: node scripts/run-review-tests.mjs <test-file> <name-regex>
 * Prints "review tests passed: <file> /<regex>/ n=<count>" on success.
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const [file, pattern] = process.argv.slice(2)
if (!file || !pattern) {
  console.error('usage: node scripts/run-review-tests.mjs <test-file> <name-regex>')
  process.exit(2)
}
const re = new RegExp(pattern)
const dir = mkdtempSync(path.join(tmpdir(), 'pp-review-run-'))
const json = path.join(dir, 'r.json')
spawnSync(process.execPath, [path.join(root, 'node_modules/vitest/vitest.mjs'), 'run', file, '--reporter=json', `--outputFile=${json}`], {
  cwd: root,
  encoding: 'utf8',
  env: process.env,
  maxBuffer: 64 * 1024 * 1024,
})
let report
try {
  report = JSON.parse(readFileSync(json, 'utf8'))
} catch {
  console.error(`no vitest report for ${file}`)
  process.exit(1)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
const tests = report.testResults.flatMap((f) => f.assertionResults)
const matched = tests.filter((t) => re.test(t.fullName))
const bad = matched.filter((t) => t.status !== 'passed')
for (const t of tests) console.log(`${t.status === 'passed' ? 'PASS' : t.status.toUpperCase()}${re.test(t.fullName) ? '*' : ' '} ${t.fullName}`)
for (const t of bad) console.log(`  ↳ ${(t.failureMessages ?? []).join('\n').split('\n')[0]}`)
if (report.testResults.some((f) => f.status === 'failed' && f.assertionResults.length === 0)) {
  console.error(`suite failed to load: ${report.testResults.map((f) => f.message).join(' ')}`)
  process.exit(1)
}
if (matched.length === 0 || bad.length > 0) {
  console.error(`matched=${matched.length} failing=${bad.length}`)
  process.exit(1)
}
console.log(`review tests passed: ${file} /${pattern}/ n=${matched.length}`)
