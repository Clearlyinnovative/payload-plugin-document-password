#!/usr/bin/env node
/**
 * Verifies required documentation sections exist with decisive success marker.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/**
 * @param {string} filePath
 * @param {RegExp[]} patterns
 * @param {string} label
 */
function assertFileContains(filePath, patterns, label) {
  const text = fs.readFileSync(filePath, 'utf8')
  for (const pattern of patterns) {
    if (!pattern.test(text)) {
      throw new Error(`${label} missing required pattern: ${pattern}`)
    }
  }
}

try {
  assertFileContains(
    path.join(root, 'README.md'),
    [
      /lock a (specific|single) document/i,
      /password/i,
      /overrideAccess/i,
      /Local API/i,
      /unlock/i,
    ],
    'README.md',
  )

  assertFileContains(
    path.join(root, 'docs/SECURITY.md'),
    [/threat model/i, /non-goals/i, /plaintext/i, /Local API/i, /signed/i],
    'docs/SECURITY.md',
  )

  console.log('docs verification passed')
} catch (error) {
  const message = error instanceof Error ? error.message : String(error)
  console.error(message)
  process.exit(1)
}
