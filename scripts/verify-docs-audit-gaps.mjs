#!/usr/bin/env node
/**
 * Asserts docs cover audit gaps called out in GATES.md (G9).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/**
 * @param {string} rel
 * @returns {string}
 */
function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8')
}

/** @type {Array<{ file: string, needles: string[] }>} */
const checks = [
  {
    file: 'docs/guide/install.md',
    needles: [
      'file:',
      'github:',
      "name: 'title'",
      "name: 'body'",
      '/recipes/admin',
      'Enabled',
      'exact',
      'port',
    ],
  },
  {
    file: 'docs/guide/nextjs.md',
    needles: [
      'user',
      'whitelist',
      'trustedOrigins',
      'port',
      'localhost:3000',
      'payload.auth',
    ],
  },
  {
    file: 'docs/recipes/admin.md',
    needles: ['Enabled', 'Protected', 'passwordProtection.enabled'],
  },
  {
    file: 'docs/security/index.md',
    needles: ['Select bypass', 'Where oracle', 'X-Forwarded-For', 'collection:id'],
  },
]

let failed = false
for (const { file, needles } of checks) {
  const text = read(file)
  for (const needle of needles) {
    if (!text.includes(needle)) {
      console.error(`MISSING in ${file}: ${JSON.stringify(needle)}`)
      failed = true
    }
  }
}

if (failed) {
  process.exit(1)
}
console.log('docs audit gaps verification passed')
