#!/usr/bin/env node
/**
 * Packaging gate: the published tarball must contain a fresh build, a LICENSE,
 * and no docs build caches, sandbox artefacts, databases or tsbuildinfo.
 * Prints "pack verification passed" only when every assertion holds.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
const errors = []

if (!/tsc|build/.test(pkg.scripts?.prepack ?? '')) errors.push('package.json needs a prepack script that builds dist')
if (!/rm|rimraf|clean|node /.test(`${pkg.scripts?.prepack ?? ''} ${pkg.scripts?.build ?? ''}`)) errors.push('build/prepack must clean dist before compiling')
if (pkg.peerDependenciesMeta?.payload?.optional) errors.push('payload must be a required peer dependency')

const out = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: root, encoding: 'utf8' })
const info = JSON.parse(out)[0]
const files = info.files.map((f) => f.path)
const has = (p) => files.includes(p)

for (const need of ['LICENSE', 'dist/index.js', 'dist/index.d.ts', 'dist/hooks/beforeOperationGate.js', 'dist/client/index.js', 'dist/next/index.js', 'dist/admin/index.js', 'scripts/doctor.mjs']) {
  if (!has(need)) errors.push(`missing from tarball: ${need}`)
}
for (const f of files) {
  if (/^docs\/\.vitepress\//.test(f)) errors.push(`docs build/cache shipped: ${f}`)
  if (/^dist\/(dev|tests|scripts)\//.test(f)) errors.push(`non-library build output shipped: ${f}`)
  if (/\.tsbuildinfo$|\.db$|\.sqlite$/.test(f)) errors.push(`artefact shipped: ${f}`)
}

// Every src module must have a compiled counterpart no older than its source.
const walk = (d) => readdirSync(d).flatMap((n) => {
  const p = path.join(d, n)
  return statSync(p).isDirectory() ? walk(p) : [p]
})
for (const src of walk(path.join(root, 'src')).filter((p) => /\.tsx?$/.test(p) && !/\.d\.ts$/.test(p))) {
  const rel = path.relative(path.join(root, 'src'), src).replace(/\.tsx?$/, '.js')
  const dist = path.join(root, 'dist', rel)
  try {
    if (statSync(dist).mtimeMs + 1000 < statSync(src).mtimeMs) errors.push(`stale dist: ${rel}`)
  } catch {
    errors.push(`no dist for src: ${rel}`)
  }
}

// Round 2 (D-1): relative links in shipped markdown must resolve inside the
// tarball — an adopter reading node_modules/<pkg>/README.md has nothing else.
for (const md of files.filter((f) => f.endsWith('.md'))) {
  const text = readFileSync(path.join(root, md), 'utf8')
  for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = (m[1] ?? '').split('#')[0] ?? ''
    if (target === '' || /^[a-z][a-z0-9+.-]*:/i.test(target)) continue
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(md), target))
    if (!has(resolved)) errors.push(`dead relative link in shipped ${md}: ${m[1]}`)
  }
}

if (info.unpackedSize > 1_500_000) errors.push(`unpacked size ${info.unpackedSize} > 1.5 MB`)

if (errors.length) {
  console.error(errors.slice(0, 40).join('\n'))
  console.error(`${errors.length} packaging problem(s)`)
  process.exit(1)
}
console.log(`files=${files.length} unpacked=${info.unpackedSize}`)
console.log('pack verification passed')
