#!/usr/bin/env node
/**
 * Extracts every ```ts / ```tsx block from docs/**\/*.md and typechecks it in a
 * create-payload-app style project (tests/review/consumer-types settings,
 * generated slug types) against the built package. A block may opt out only
 * with an HTML comment `<!-- docs-sample: signature -->` on the line before
 * the fence (for type signatures that are not runnable code).
 * Prints "docs samples typecheck passed" on success.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const docs = path.join(root, 'docs')
const outDir = path.join(root, 'tests/review/consumer-types/.generated')
rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

const walk = (d) => readdirSync(d).flatMap((n) => {
  if (n.startsWith('.')) return []
  const p = path.join(d, n)
  return statSync(p).isDirectory() ? walk(p) : p.endsWith('.md') ? [p] : []
})

let count = 0
const skipped = []
for (const file of walk(docs)) {
  const lines = readFileSync(file, 'utf8').split('\n')
  for (let i = 0; i < lines.length; i++) {
    const m = /^```(ts|tsx)\b/.exec(lines[i])
    if (!m) continue
    let j = i + 1
    while (j < lines.length && !/^```\s*$/.test(lines[j])) j++
    const code = lines.slice(i + 1, j).join('\n')
    const rel = path.relative(docs, file)
    if (/<!--\s*docs-sample:\s*signature\s*-->/.test(lines[i - 1] ?? '')) {
      skipped.push(`${rel}:${i + 1}`)
    } else {
      const base = rel.replace(/[\\/]/g, '__').replace(/\.md$/, '')
      // A first line like `// app/pages/[id]/page.tsx` places the block at that
      // path (per docs page), so samples that import their siblings resolve.
      const header = /^\/\/\s*((?:[\w.\[\]()@-]+\/)*[\w.\[\]()@-]+\.tsx?)\s*$/.exec(code.split('\n')[0] ?? '')
      const name = header ? path.join(base, header[1]) : `${base}__L${i + 1}.tsx`
      const isModule = /^\s*(import|export)\s/m.test(code)
      mkdirSync(path.dirname(path.join(outDir, name)), { recursive: true })
      writeFileSync(path.join(outDir, name), `${code}\n// ${rel}:${i + 1}\n${isModule ? '' : 'export {}\n'}`)
      count++
    }
    i = j
  }
}
writeFileSync(
  path.join(outDir, 'globals.d.ts'),
  `// Free variables doc fragments may assume (declared, not invented API).
declare const payload: import('payload').Payload
declare const id: string
declare const password: string
declare const request: Request
declare const token: string
declare const doc: { id: number | string; passwordProtection: { version: number } }
declare const router: { refresh(): void }
`,
)
writeFileSync(
  path.join(outDir, 'tsconfig.json'),
  JSON.stringify({ extends: '../tsconfig.json', include: ['./**/*.ts', './**/*.tsx', '../payload-types.ts', '../app/**/*.tsx'] }, null, 2),
)
const tsc = spawnSync(process.execPath, [path.join(root, 'node_modules/typescript/bin/tsc'), '-p', path.join(outDir, 'tsconfig.json')], { encoding: 'utf8' })
const out = `${tsc.stdout}${tsc.stderr}`
if (tsc.status !== 0) {
  process.stdout.write(out)
  console.error(`docs samples typecheck failed (${count} blocks checked)`)
  process.exit(1)
}
if (count < 10) {
  console.error(`only ${count} samples found — extraction broken?`)
  process.exit(1)
}
console.log(`checked=${count} signatures-skipped=${skipped.length} (${skipped.join(', ')})`)
console.log('docs samples typecheck passed')
