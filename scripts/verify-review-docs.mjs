#!/usr/bin/env node
/**
 * Asserts the documentation corrections from the 2026-12-15 review are in
 * place. Each rule names the finding it closes. Prints
 * "review docs verification passed" only when all rules hold.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => readFileSync(path.join(root, rel), 'utf8')
const all = (() => {
  const walk = (d) => readdirSync(d).flatMap((n) => {
    if (n.startsWith('.')) return []
    const p = path.join(d, n)
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.md') ? [p] : []
  })
  return walk(path.join(root, 'docs')).map((p) => [path.relative(root, p), readFileSync(p, 'utf8')])
})()
const errors = []
const must = (id, rel, re, why) => { if (!re.test(read(rel))) errors.push(`${id} ${rel}: missing ${re} — ${why}`) }
const mustNot = (id, rel, re, why) => { if (re.test(read(rel))) errors.push(`${id} ${rel}: still has ${re} — ${why}`) }
const nowhere = (id, re, why, except = []) => { for (const [rel, t] of all) if (!except.includes(rel) && re.test(t)) errors.push(`${id} ${rel}: ${re} — ${why}`) }

// Security model statements must match behaviour
must('HIGH-2/3', 'docs/security/index.md', /canonical|String\(doc\.id\)/i, 'rate-limit bucket keyed on the canonical document id')
must('LOW-1', 'docs/security/index.md', /lock(?:s|ed)? out|denial[- ]of[- ]service|DoS/i, 'state the doc-scoped limiter trade-off')
must('LOW-2', 'docs/security/index.md', /Retry-After/, 'document Retry-After on 429')
must('LOW-3', 'docs/security/index.md', /Cache-Control/, 'document caching headers / CDN guidance')
must('MEDIUM-2', 'docs/security/index.md', /version[\s\S]{0,200}(server|not (client-)?writable|read-only)/i, 'version/hash are server-controlled')
must('MEDIUM-8', 'docs/security/index.md', /empty `?trustedOrigins`?[\s\S]{0,160}(every|all|any) environment|fails closed in (every|all) environments/i, 'empty trustedOrigins fails closed everywhere')
must('LOW-4', 'docs/security/index.md', /share token[\s\S]{0,200}(cannot|can't|not) be used as (an )?unlock cookie|typ/i, 'token domain separation')
// Share links recipe
must('HIGH-5', 'docs/recipes/share-links.md', /isPrivilegedUnlockUser/, 'mint recipe uses the privileged check')
mustNot('HIGH-5', 'docs/recipes/share-links.md', /if \(!req\.user\)/, 'Boolean(user)-style mint guard')
mustNot('HIGH-5', 'docs/recipes/share-links.md', /showHiddenFields: true/, 'mint recipe no longer needs showHiddenFields')
must('LOW-doc', 'docs/recipes/share-links.md', /Referer|referrer|query string/i, 'warn about token-in-URL leakage')
must('LOW-6', 'docs/api/share.md', /30 days|2592000|2_592_000/, 'document the TTL ceiling')
// Configuration / whitelist
must('HIGH-6', 'docs/guide/configuration.md', /createWhitelistUsers/, 'whitelist example ORs the default')
must('HIGH-6', 'docs/guide/configuration.md', /admin/i, 'explain admin-panel impact of a replacing whitelist')
must('MEDIUM-7', 'docs/guide/configuration.md', /unknown|does not exist|throws/i, 'typo in collections throws')
must('LOW-6', 'docs/guide/configuration.md', /30 days|2592000|2_592_000/, 'tokenExpiration ceiling')
// Install / packaging
mustNot('INSTALL', 'docs/guide/install.md', /npm install github:clearlyinnovative/, 'GitHub install fails while the repo is private')
must('INSTALL', 'docs/guide/install.md', /npm pack|\.tgz/, 'document the tarball install path')
// Programmatic locking + encryptFields migration + GraphQL + admin badge
must('GAP', 'docs/api/fields.md', /password:\s*['"]/, 'show programmatic lock via passwordProtection.password')
must('MEDIUM-3', 'docs/api/fields.md', /enabled[\s\S]{0,120}(requires|without) (a )?password/i, 'enabled without password is rejected')
must('GAP', 'docs/recipes/encrypt-fields.md', /re-?save|migration|existing (locked )?documents/i, 'existing docs encrypt on next save')
must('MEDIUM-4', 'docs/guide/unlock-flow.md', /GraphQL[\s\S]{0,300}passwordProtected/, 'GraphQL clients detect locks via passwordProtected')
must('GAP', 'docs/recipes/admin.md', /Columns/, 'enable the Enabled column to see the badge')
// API reference accuracy
must('LOW-7', 'docs/api/crypto.md', /formatClearUnlockSetCookieHeader\(name(, options\?)?\)/, 'single-arg signature works')
nowhere('API', /assertSameOrigin/, 'internal helper must not be listed as public API (api/index says assert* are internal)', ['docs/changelog.md', 'docs/migration.md'])
mustNot('API', 'docs/api/types.md', /src\//, 'consumers do not get src/')
must('NEXT', 'docs/guide/nextjs.md', /notFound\(/, 'Next sample handles a missing id')
// Changelog + marketing numbers
must('CHANGELOG', 'docs/changelog.md', /0\.1\.1|Unreleased/, 'changelog lists the review fixes')
mustNot('HOME', 'docs/index.md', /\b152\b/, 'hard-coded test count goes stale')
// Changelog claims that were false
for (const [rel, t] of all) {
  if (/lock checks Origin/.test(t) && !/0\.1\.1|Unreleased/.test(t)) errors.push(`CHANGELOG ${rel}: unverifiable claim`)
}

// ---- Round 2 (docs-review-0.1.1.md) ----
mustNot('R2 D-2', 'docs/security/index.md', /Protect drafts, versions/, 'versions are now gated; the non-goal contradicted the read-path section')
must('R2 H-1', 'docs/security/index.md', /version[\s\S]{0,300}whitelist/i, 'state who can read version history')
must('R2 H-2', 'docs/recipes/encrypt-fields.md', /findPasswordGated|withPasswordGate/, 'gated loaders decrypt encryptFields for unlocked readers')
must('R2 D-3', 'docs/api/helpers.md', /whitelistUsers[\s\S]{0,300}(plugin|configured)/i, 'helpers use the plugin-configured whitelist')
must('R2 M-1', 'docs/recipes/redis.md', /503/, 'limiter outage answers 503')
must('R2 M-2', 'docs/api/fields.md', /403/, 'password writes by non-whitelisted users are refused')
must('R2 M-2', 'docs/security/index.md', /password[\s\S]{0,300}whitelist/i, 'only whitelisted users (or trusted server code) change protection')
must('R2 M-3', 'docs/guide/configuration.md', /publicFields/, 'document the publicFields option')
must('R2 M-3', 'docs/guide/configuration.md', /400/, 'disallowed public predicates answer 400')
must('R2 M-3', 'docs/migration.md', /publicFields/, 'migration: slug lookups need publicFields')
mustNot('R2 L-1', 'docs/recipes/share-links.md', /The plugin checks Origin/, 'redeem does not check Origin (GET capability link)')
must('R2 L-2', 'docs/guide/unlock-flow.md', /Referer/, 'Origin falls back to Referer when Origin is absent')
must('R2 L-3', 'docs/guide/configuration.md', /warn/i, 'empty trustedOrigins logs a warning at init')
must('R2 L-6', 'docs/security/index.md', /populat/i, 'responses that populate protected docs are private/no-store')
must('R2 D-5', 'docs/guide/install.md', /generate:types/, 'regenerate Payload types after adding the plugin')
mustNot('R2 D-5', 'docs/guide/nextjs.md', /\.catch\(\(\) => notFound\(\)\)/, 'do not turn every error into a 404')
must('R2 D-5', 'docs/guide/nextjs.md', /NotFound/, 'map only Payload NotFound to notFound()')
mustNot('R2 D-4', 'docs/security/comparison.md', /present = 1/, 'meaningless chart')
mustNot('R2 D-4', 'docs/index.md', /Built for real embargo work/, 'marketing claim')
if (/vs old dead plugin/i.test(read('README.md'))) errors.push('R2 D-4 README.md: self-comparison against an untested competitor')

if (errors.length) {
  console.error(errors.join('\n'))
  console.error(`${errors.length} docs rule(s) failing`)
  process.exit(1)
}
console.log('review docs verification passed')
