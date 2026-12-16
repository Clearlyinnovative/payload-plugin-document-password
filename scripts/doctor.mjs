#!/usr/bin/env node
/**
 * Consumer security doctor for apps that use
 * `@clearlyinnovative/payload-plugin-document-password`.
 *
 * Scans **your application** (not the plugin package) to:
 * 1. Discover which collections are password-protected via the plugin
 * 2. Confirm those collection configs and surrounding code stay secure
 * 3. Find every load/return path that can expose locked document content
 *
 * Usage:
 *   npx document-password-doctor /path/to/your-app
 *   node scripts/doctor.mjs --project /path/to/your-app [--strict-warn]
 *
 * Exit 0 only when there are zero FAIL findings.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

/** @typedef {'FAIL' | 'WARN' | 'PASS'} Severity */

/**
 * @typedef {object} Finding
 * @property {Severity} severity
 * @property {string} id
 * @property {string} message
 * @property {string} [file]
 */

/** @typedef {{ path: string, rel: string, source: string }} CodeFile */

/** @type {Finding[]} */
const findings = []

/**
 * @param {Severity} severity
 * @param {string} id
 * @param {string} message
 * @param {string} [file]
 */
function add(severity, id, message, file) {
  findings.push({ severity, id, message, ...(file ? { file } : {}) })
}

/**
 * @param {string} dir
 * @param {(name: string) => boolean} filter
 * @returns {string[]}
 */
function walk(dir, filter) {
  /** @type {string[]} */
  const out = []
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (
        [
          'node_modules',
          'dist',
          '.git',
          '.next',
          '.unlazy',
          'coverage',
          'build',
          '.turbo',
          '.vercel',
          'out',
        ].includes(entry.name)
      ) {
        continue
      }
      out.push(...walk(full, filter))
    } else if (filter(entry.name)) {
      out.push(full)
    }
  }
  return out
}

/**
 * @param {string} filePath
 * @returns {string}
 */
function read(filePath) {
  return fs.readFileSync(filePath, 'utf8')
}


/**
 * Replaces comments with whitespace (keeping string contents and offsets) so
 * that heuristics never match text that only appears in comments.
 *
 * @param {string} src
 * @returns {string}
 */
function stripComments(src) {
  let out = ''
  let i = 0
  const n = src.length
  while (i < n) {
    const c = src[i]
    const d = src[i + 1]
    if (c === '/' && d === '/') {
      while (i < n && src[i] !== '\n') {
        out += ' '
        i++
      }
    } else if (c === '/' && d === '*') {
      out += '  '
      i += 2
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        out += src[i] === '\n' ? '\n' : ' '
        i++
      }
      if (i < n) {
        out += '  '
        i += 2
      }
    } else if (c === "'" || c === '"' || c === '`') {
      out += c
      i++
      while (i < n && src[i] !== c) {
        if (src[i] === '\\') {
          out += src[i]
          i++
        }
        if (c !== '`' && src[i] === '\n') break
        if (i < n) out += src[i]
        i++
      }
      if (i < n && src[i] === c) {
        out += c
        i++
      }
    } else {
      out += c
      i++
    }
  }
  return out
}

/**
 * Index of the bracket matching the opener at `openIdx` (string-aware), or -1.
 *
 * @param {string} src
 * @param {number} openIdx
 * @returns {number}
 */
function matchClose(src, openIdx) {
  const open = src[openIdx]
  const close = open === '(' ? ')' : open === '{' ? '}' : ']'
  let depth = 0
  for (let i = openIdx; i < src.length; i++) {
    const c = src[i]
    if (c === "'" || c === '"' || c === '`') {
      i++
      while (i < src.length && src[i] !== c) {
        if (src[i] === '\\') i++
        else if (c !== '`' && src[i] === '\n') break
        i++
      }
    } else if (c === open) depth++
    else if (c === close && --depth === 0) return i
  }
  return -1
}

/**
 * Smallest enclosing function-body range `[start, end]` around `pos`, or the
 * whole file when the position is at module level.
 *
 * @param {string} src
 * @param {number} pos
 * @returns {[number, number]}
 */
function enclosingFunction(src, pos) {
  /** @type {number[]} */
  const stack = []
  for (let i = 0; i < pos; i++) {
    const c = src[i]
    if (c === "'" || c === '"' || c === '`') {
      i++
      while (i < pos && src[i] !== c) {
        if (src[i] === '\\') i++
        else if (c !== '`' && src[i] === '\n') break
        i++
      }
    } else if (c === '{') stack.push(i)
    else if (c === '}') stack.pop()
  }
  for (let k = stack.length - 1; k >= 0; k--) {
    const idx = /** @type {number} */ (stack[k])
    const before = src.slice(0, idx).trimEnd()
    let isFn = before.endsWith('=>')
    if (!isFn && /\)\s*(?::\s*[^{};=()]*)?$/.test(before)) {
      let j = before.lastIndexOf(')')
      let depth = 0
      for (; j >= 0; j--) {
        if (before[j] === ')') depth++
        else if (before[j] === '(' && --depth === 0) break
      }
      const word = before.slice(0, Math.max(j, 0)).match(/([A-Za-z_$][\w$]*)\s*$/)
      isFn = !(word && /^(if|for|while|switch|catch|with)$/.test(word[1] ?? ''))
    }
    if (isFn) {
      const end = matchClose(src, idx)
      return [idx, end === -1 ? src.length : end]
    }
  }
  return [0, src.length]
}

/** Gate helpers that take the already-loaded value. */
const DOC_GATE_HELPERS = ['getPasswordGatedDoc', 'gateDocumentAfterRead']
/** Gate helpers that perform the load themselves. */
const LOADER_GATE_HELPERS = [
  'findPasswordGatedByID',
  'findPasswordGated',
  'withPasswordGateByID',
  'withPasswordGateFind',
]
const GATE_CALL_RE = new RegExp(
  `\\b(${[...DOC_GATE_HELPERS, ...LOADER_GATE_HELPERS].join('|')})\\s*\\(`,
  'g',
)
const PRIVILEGED_GUARD_RE = /\bisPrivilegedUnlockUser\s*\(/

/** Const string aliases (`const SLUG = 'pages'`) gathered across the app. @type {Map<string, string>} */
const stringAliases = new Map()

/**
 * @param {string} source
 */
function collectAliases(source) {
  const re =
    /\bconst\s+([A-Za-z_$][\w$]*)\s*(?::\s*[^=\n]+)?=\s*(['"`])([^'"`\n$\\]*)\2/g
  let m
  while ((m = re.exec(source)) !== null) {
    if (m[1] && m[3] !== undefined && !stringAliases.has(m[1])) {
      stringAliases.set(m[1], m[3])
    }
  }
}

/**
 * Collection slug named by a Local API args object, resolving const aliases.
 *
 * @param {string} args
 * @returns {string | null}
 */
function collectionOf(args) {
  const lit = args.match(/\bcollection\s*:\s*(['"`])([^'"`]*)\1/)
  if (lit) return lit[2] ?? null
  const ref = args.match(/\bcollection\s*:\s*([A-Za-z_$][\w$]*)/)
  if (ref?.[1]) return stringAliases.get(ref[1]) ?? null
  if (/[{,]\s*collection\s*(?=[,}])/.test(args)) {
    return stringAliases.get('collection') ?? null
  }
  return null
}

/**
 * True when gate helper *calls* (not mentions) appear in the source.
 *
 * @param {string} source
 * @returns {boolean}
 */
function callsGateHelper(source) {
  GATE_CALL_RE.lastIndex = 0
  return GATE_CALL_RE.test(source)
}

/**
 * Per-call-site analysis of raw Local API reads of `slug` in one file.
 *
 * @param {string} source comment-stripped source
 * @param {string} slug
 * @returns {{ raw: number, internal: number, ungated: number }}
 */
function analyzeCalls(source, slug) {
  const out = { raw: 0, internal: 0, ungated: 0 }
  const re = /\.(?:findByID|find)\s*\(/g
  let m
  while ((m = re.exec(source)) !== null) {
    const open = m.index + m[0].length - 1
    const close = matchClose(source, open)
    const args = source.slice(open, close === -1 ? source.length : close + 1)
    if (collectionOf(args) !== slug) continue
    out.raw++
    if (/DOCUMENT_PASSWORD_INTERNAL_CONTEXT|documentPasswordInternal/.test(args)) {
      out.internal++
      continue
    }
    const before = source.slice(Math.max(0, m.index - 200), m.index)
    const assign = before.match(
      /(?:\{([^}]*)\}|([A-Za-z_$][\w$]*))\s*=\s*(?:await\s+)?\(?\s*[\w$.?\s]*$/,
    )
    const vars = (assign?.[1] ?? assign?.[2] ?? '')
      .split(',')
      .map((v) => (v.split(':').pop() ?? '').trim())
      .filter(Boolean)
    const [fs0, fe0] = enclosingFunction(source, m.index)
    let gated = false
    const calls = new RegExp(GATE_CALL_RE.source, 'g')
    let h
    while ((h = calls.exec(source)) !== null) {
      if (h.index < fs0 || h.index > fe0) continue
      const hOpen = h.index + h[0].length - 1
      const hClose = matchClose(source, hOpen)
      const name = h[1] ?? ''
      if (hOpen < m.index && m.index < hClose) {
        gated = true // raw load passed straight into the helper
      } else if (LOADER_GATE_HELPERS.includes(name)) {
        gated = true
      } else if (hClose > m.index) {
        const window = source.slice(Math.max(0, h.index - 80), hClose + 1)
        if (vars.length === 0 || vars.some((v) => new RegExp(`\\b${escapeRegExp(v)}\\b`).test(window))) {
          gated = true
        }
      }
      if (gated) break
    }
    if (!gated) out.ungated++
  }
  return out
}

/**
 * @param {string} slug
 * @returns {string}
 */
function escapeRegExp(slug) {
  return slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * @param {string} source
 * @param {RegExp} pattern
 * @returns {boolean}
 */
function hasUnsafeMatch(source, pattern) {
  for (const line of source.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (
      trimmed.startsWith('//') ||
      trimmed.startsWith('*') ||
      trimmed.startsWith('/*')
    ) {
      continue
    }
    if (!pattern.test(line)) continue
    if (/\b(never|not|forbid|must not|old:|anti-pattern|do not)\b/i.test(line)) {
      continue
    }
    return true
  }
  return false
}

/**
 * @param {string} source
 * @returns {string[]}
 */
function extractOptedInCollections(source) {
  /** @type {Set<string>} */
  const slugs = new Set()
  const re =
    /documentPasswordPlugin\s*\(\s*\{[\s\S]*?collections\s*:\s*\[([^\]]*)\]/g
  let match
  while ((match = re.exec(source)) !== null) {
    const inner = match[1] ?? ''
    for (const part of inner.split(',')) {
      const m = part.match(/['"`]([^'"`]+)['"`]/)
      if (m?.[1]) slugs.add(m[1])
    }
  }
  return [...slugs]
}

/**
 * Finds files that look like collection configs for a slug.
 *
 * @param {CodeFile[]} files
 * @param {string} slug
 * @returns {CodeFile[]}
 */
function findCollectionConfigs(files, slug) {
  const slugRe = new RegExp(`slug\\s*:\\s*['"\`]${escapeRegExp(slug)}['"\`]`)
  return files.filter((f) => {
    if (!slugRe.test(f.source)) return false
    // Prefer collection-looking files; still accept any slug definition.
    return (
      /CollectionConfig|collections\s*:|export\s+const\s+\w+/i.test(f.source) ||
      /collection/i.test(f.rel)
    )
  })
}

/**
 * True if source loads docs from a protected collection.
 *
 * @param {string} source
 * @param {string} slug
 * @returns {boolean}
 */
function loadsProtectedCollection(source, slug) {
  const e = escapeRegExp(slug)
  // URL strings that target plugin-owned endpoints (unlock / lock / share redeem)
  // never return a protected document body, so merely naming them is not a
  // load path. Local API reads are detected separately (analyzeCalls).
  const pluginEndpoint = new RegExp(
    `['"\`][^'"\`]*\\/${e}\\/[^'"\`]*\\/(?:unlock|lock|share\\/redeem)(?:[/?#][^'"\`]*)?['"\`]`,
    'g',
  )
  source = source.replace(pluginEndpoint, "''")
  const patterns = [
    new RegExp(`collection\\s*:\\s*['"\`]${e}['"\`]`),
    new RegExp(`['"\`]/api/${e}(?:/|['"\`])`),
    new RegExp(`fetch\\s*\\(\\s*['"\`][^'"\`]*\\/${e}(?:\\/|\\?|['"\`])`),
    new RegExp(`\\b${e}\\b[\\s\\S]{0,80}\\.(?:findByID|find)\\s*\\(`),
    new RegExp(`(?:findByID|find)\\s*\\([\\s\\S]{0,120}collection\\s*:\\s*['"\`]${e}['"\`]`),
  ]
  return patterns.some((re) => re.test(source))
}

/**
 * True if this file appears to return document data to a client/caller.
 *
 * @param {string} source
 * @param {string} rel
 * @returns {boolean}
 */
function returnsDocToCaller(source, rel) {
  return (
    /return\s+(?:doc|page|post|document|result|data|json|gated)/i.test(source) ||
    /Response\.json\s*\(/.test(source) ||
    /NextResponse\.json\s*\(/.test(source) ||
    /res\.(?:json|send)\s*\(/.test(source) ||
    /generateMetadata|page\.tsx|route\.ts|loader/i.test(rel)
  )
}

/**
 * @param {string} source
 * @returns {boolean}
 */
function hasGateHelper(source) {
  return callsGateHelper(source)
}

/**
 * True when source uses the documented internal unlock/mint context
 * (`DOCUMENT_PASSWORD_INTERNAL_CONTEXT` / `documentPasswordInternal`).
 *
 * @param {string} source
 * @returns {boolean}
 */
function hasInternalDocumentPasswordContext(source) {
  return /DOCUMENT_PASSWORD_INTERNAL_CONTEXT|documentPasswordInternal/.test(
    source,
  )
}

/**
 * Audits one opted-in collection: config + all surrounding code.
 *
 * @param {string} slug
 * @param {CodeFile[]} files
 */
function auditCollection(slug, files) {
  add('PASS', 'C-COL-SCAN', `Scanning collection "${slug}" config and call sites`)

  const configs = findCollectionConfigs(files, slug)
  if (configs.length === 0) {
    add(
      'FAIL',
      'C-COL-MISSING',
      `Opted-in collection "${slug}" has no local slug: '${slug}' definition — doctor cannot confirm collection security`,
    )
  } else {
    add(
      'PASS',
      'C-COL-FOUND',
      `Found collection config for "${slug}"`,
      configs.map((c) => c.rel).join(', '),
    )

    for (const cfg of configs) {
      auditCollectionConfig(slug, cfg)
    }
  }

  /** @type {string[]} */
  const ungated = []
  /** @type {string[]} */
  const gated = []

  for (const file of files) {
    const calls = analyzeCalls(file.source, slug)
    if (calls.raw === 0 && !loadsProtectedCollection(file.source, slug)) continue
    // Skip the plugin registration file if it only configures the plugin.
    if (
      /documentPasswordPlugin/.test(file.source) &&
      !/\.findByID\s*\(|\.find\s*\(|fetch\s*\(|Response\.json|return\s+doc/.test(
        file.source,
      )
    ) {
      continue
    }
    // Skip pure collection config files that only define the schema (no loaders).
    if (
      configs.some((c) => c.path === file.path) &&
      !/\.findByID\s*\(|payload\.find|fetch\s*\(|getPasswordGatedDoc/.test(
        file.source,
      )
    ) {
      // Config already audited separately.
      continue
    }

    // Per-call-site: when raw reads exist, every non-internal one must reach a
    // gate helper call on its own path; otherwise fall back to file-level.
    const gatedHere =
      calls.raw > 0
        ? calls.ungated === 0 && calls.internal < calls.raw && hasGateHelper(file.source)
        : hasGateHelper(file.source)
    const internalCtx =
      calls.internal > 0 || (calls.raw === 0 && hasInternalDocumentPasswordContext(file.source))
    const guarded =
      PRIVILEGED_GUARD_RE.test(file.source) &&
      !/(?:^|\/)(?:page|layout)\.[jt]sx?$|generateMetadata|getStatic|getServerSide/.test(
        file.rel,
      )
    const returns = returnsDocToCaller(file.source, file.rel)
    const overrideTrue = /overrideAccess\s*:\s*true/.test(file.source)
    const showHidden = /showHiddenFields\s*:\s*true/.test(file.source)
    const publicSurface =
      /page\.tsx|layout\.tsx|route\.ts|loader|generateMetadata|getStaticProps|getServerSideProps|preview|public/i.test(
        file.rel,
      ) || /public|visitor|preview|embargo|frontend/i.test(file.source)

    // Documented share-mint / unlock-internal recipe: findByID + internal context.
    if (
      internalCtx &&
      /\.findByID\s*\(/.test(file.source) &&
      !gatedHere &&
      !guarded
    ) {
      ungated.push(file.rel)
      add(
        'FAIL',
        /(?:^|\/)(?:page|layout)\.[jt]sx?$|route\.[jt]s$|generateMetadata/.test(file.rel)
          ? 'C-INTERNAL-CONTEXT-PUBLIC'
          : 'C-MINT-AUTH',
        `Collection "${slug}": DOCUMENT_PASSWORD_INTERNAL_CONTEXT bypasses the password gate and is only allowed in a mint/unlock endpoint guarded by isPrivilegedUnlockUser({ user: req.user })`,
        file.rel,
      )
      continue
    }
    if (
      internalCtx &&
      /\.findByID\s*\(/.test(file.source) &&
      !gatedHere
    ) {
      gated.push(file.rel)
      add(
        'PASS',
        'C-INTERNAL-CONTEXT-MINT',
        `Collection "${slug}": findByID uses DOCUMENT_PASSWORD_INTERNAL_CONTEXT (trusted mint/unlock load)`,
        file.rel,
      )
      if (showHidden) {
        add(
          'WARN',
          'C-SHOW-HIDDEN-INTERNAL',
          `Collection "${slug}": showHiddenFields:true with internal context — keep server-only (share mint recipe)`,
          file.rel,
        )
      }
      if (overrideTrue) {
        add(
          'WARN',
          'C-OVERRIDE-TRUE-INTERNAL',
          `Collection "${slug}": overrideAccess:true with internal context — keep server-only (share mint recipe)`,
          file.rel,
        )
      }
      continue
    }

    if (gatedHere) {
      gated.push(file.rel)
      if (
        /getPasswordGatedDoc\s*\(/.test(file.source) &&
        !/cookies\s*:/.test(file.source) &&
        !/cookieHeader\s*:/.test(file.source)
      ) {
        add(
          'WARN',
          'C-HELPER-NO-COOKIES',
          `Collection "${slug}": getPasswordGatedDoc without cookies — visitor unlock will not apply`,
          file.rel,
        )
      } else {
        add(
          'PASS',
          'C-GATED-PATH',
          `Collection "${slug}": load path uses gate helper`,
          file.rel,
        )
      }
      if (overrideTrue && publicSurface) {
        add(
          'WARN',
          'C-OVERRIDE-TRUE-GATED',
          `Collection "${slug}": prefer overrideAccess:false with getPasswordGatedDoc on public surfaces`,
          file.rel,
        )
      }
      if (showHidden && !internalCtx) {
        add(
          'FAIL',
          'C-SHOW-HIDDEN',
          `Collection "${slug}": showHiddenFields:true can expose password hash on secure docs`,
          file.rel,
        )
      } else if (showHidden && internalCtx) {
        add(
          'WARN',
          'C-SHOW-HIDDEN-INTERNAL',
          `Collection "${slug}": showHiddenFields:true with internal context — keep server-only`,
          file.rel,
        )
      }
      continue
    }

    // Ungated reference
    if (returns || publicSurface || /\.findByID\s*\(|payload\.find/.test(file.source)) {
      ungated.push(file.rel)
      add(
        'FAIL',
        'C-UNGATED-PATH',
        `Collection "${slug}": code loads/returns docs without a gated loader (getPasswordGatedDoc / findPasswordGatedByID / withPasswordGate*) — locked content may leak`,
        file.rel,
      )
      if (overrideTrue) {
        add(
          'FAIL',
          'C-OVERRIDE-TRUE',
          `Collection "${slug}": overrideAccess:true without gate helper`,
          file.rel,
        )
      }
      if (publicSurface) {
        add(
          'FAIL',
          'C-PUBLIC-SURFACE',
          `Collection "${slug}": public/SSR/route surface returns protected docs ungated`,
          file.rel,
        )
      }
      if (showHidden) {
        add(
          'FAIL',
          'C-SHOW-HIDDEN',
          `Collection "${slug}": showHiddenFields:true without gate`,
          file.rel,
        )
      }
    } else {
      add(
        'WARN',
        'C-REF-UNCLEAR',
        `Collection "${slug}": references protected slug; could not confirm a gate — review manually`,
        file.rel,
      )
    }
  }

  if (gated.length > 0 && ungated.length === 0) {
    add(
      'PASS',
      'C-COL-SECURE-PATHS',
      `Collection "${slug}": all detected load/return paths use the gate helper (${gated.length} file(s))`,
    )
  } else if (ungated.length > 0) {
    add(
      'FAIL',
      'C-COL-INSECURE',
      `Collection "${slug}": ${ungated.length} ungated path(s): ${ungated.join(', ')}`,
    )
  }
}

/**
 * Audits a collection config file for insecure patterns around secure docs.
 *
 * @param {string} slug
 * @param {CodeFile} cfg
 */
function auditCollectionConfig(slug, cfg) {
  const src = cfg.source
  const rel = cfg.rel

  // Custom endpoints that return documents
  if (/endpoints\s*:\s*\[/.test(src) && /\.findByID\s*\(|payload\.find/.test(src)) {
    if (hasGateHelper(src)) {
      add(
        'PASS',
        'C-COL-ENDPOINT-GATED',
        `Collection "${slug}": custom endpoint uses gate helper`,
        rel,
      )
    } else if (
      hasInternalDocumentPasswordContext(src) &&
      PRIVILEGED_GUARD_RE.test(src)
    ) {
      add(
        'PASS',
        'C-COL-ENDPOINT-INTERNAL',
        `Collection "${slug}": custom endpoint uses DOCUMENT_PASSWORD_INTERNAL_CONTEXT (trusted mint)`,
        rel,
      )
    } else {
      add(
        'FAIL',
        'C-COL-ENDPOINT',
        `Collection "${slug}": custom endpoint loads docs without gate helper`,
        rel,
      )
    }
  }

  // afterRead that returns doc without acknowledging password gate
  if (
    /afterRead\s*:/.test(src) &&
    /return\s+doc/.test(src) &&
    !/passwordProtected|getPasswordGatedDoc|gateDocumentAfterRead|passwordProtection/.test(
      src,
    )
  ) {
    add(
      'WARN',
      'C-COL-AFTERREAD',
      `Collection "${slug}": custom afterRead returns doc — ensure it does not strip/replace the plugin password gate`,
      rel,
    )
  }

  // access.read: () => true is OK for public collections IF Local API is gated;
  // warn that Local API still bypasses access by default.
  if (/access\s*:\s*\{[\s\S]*?read\s*:\s*\(\s*\)\s*=>\s*true/.test(src)) {
    add(
      'WARN',
      'C-COL-PUBLIC-READ',
      `Collection "${slug}": access.read allows everyone — password gate depends on afterRead + getPasswordGatedDoc for Local API; do not return Local API docs raw`,
      rel,
    )
  }

  if (/versions\s*:\s*(true|\{)/.test(src) || /drafts\s*:\s*true/.test(src)) {
    add(
      'WARN',
      'C-COL-VERSIONS',
      `Collection "${slug}": versions/drafts enabled — preview/version reads must use the same gate helper`,
      rel,
    )
  }

  // Relationships into this protected collection from other configs are checked
  // when we scan those files for the slug; here warn if this collection
  // populates deeply without maxDepth.
  if (/depth\s*:\s*[2-9]/.test(src) || /defaultDepth\s*:\s*[2-9]/.test(src)) {
    add(
      'WARN',
      'C-COL-DEPTH',
      `Collection "${slug}": elevated depth may populate related protected content — gate nested docs too`,
      rel,
    )
  }

  if (/passwordProtection\.hash/.test(src)) {
    add(
      'FAIL',
      'C-COL-HASH',
      `Collection "${slug}": config/code references passwordProtection.hash`,
      rel,
    )
  }

  add(
    'PASS',
    'C-COL-CONFIG-REVIEWED',
    `Collection "${slug}": config reviewed for endpoints, afterRead, access, versions`,
    rel,
  )
}

/**
 * Global app-level checks (plugin registration, whitelist, hash leaks).
 *
 * @param {CodeFile[]} files
 * @param {string[]} collections
 */
function auditAppGlobals(files, collections) {
  const allSource = files.map((f) => f.source).join('\n')

  const pluginInPluginsArray =
    /plugins\s*:\s*\[[\s\S]*documentPasswordPlugin/.test(allSource)
  if (!pluginInPluginsArray && /documentPasswordPlugin\s*\(/.test(allSource)) {
    add(
      'WARN',
      'C-PLUGIN-NOT-IN-ARRAY',
      'documentPasswordPlugin(...) found but not clearly inside a plugins: [ ...] array — confirm it is registered on the Payload config',
    )
  } else if (pluginInPluginsArray) {
    add(
      'PASS',
      'C-PLUGIN-REGISTERED',
      'documentPasswordPlugin appears registered in plugins array',
    )
  }

  if (
    hasUnsafeMatch(
      allSource,
      /Boolean\(\s*(?:req\.)?user\s*\)|!!\s*(?:req\.)?user\b/,
    )
  ) {
    add(
      'FAIL',
      'C-BOOL-USER',
      'Boolean(user) / !!user found — recreates old whitelist bypass if used for password unlock',
    )
  } else {
    add('PASS', 'C-NO-BOOL-USER', 'No Boolean(user) bypass pattern detected')
  }

  if (hasUnsafeMatch(allSource, /passwordProtection\.hash/)) {
    add(
      'FAIL',
      'C-HASH-EXPOSE',
      'passwordProtection.hash is read in app code — never send it to clients',
    )
  } else {
    add('PASS', 'C-NO-HASH-READ', 'No passwordProtection.hash reads detected')
  }

  const usesHelper = callsGateHelper(allSource)

  // Share minting must be limited to privileged users, not any authenticated user.
  for (const file of files) {
    if (/\bcreateShareLink\s*\(/.test(file.source) && !PRIVILEGED_GUARD_RE.test(file.source)) {
      add(
        'FAIL',
        'C-MINT-AUTH',
        'createShareLink is called without an isPrivilegedUnlockUser({ user }) guard — "any authenticated user" (e.g. a customer) could mint share links',
        file.rel,
      )
    }
  }
  if (collections.length > 0 && !usesHelper) {
    add(
      'FAIL',
      'C-NO-HELPER',
      'App never calls a gated loader (getPasswordGatedDoc / findPasswordGatedByID / withPasswordGateByID) — secure collections cannot be safely loaded via Local API',
    )
  } else if (usesHelper) {
    add(
      'PASS',
      'C-HELPER',
      'App uses a gated loader helper',
    )
  }

  // Fetch to REST without credentials (cookies) for protected collections
  for (const file of files) {
    for (const slug of collections) {
      const e = escapeRegExp(slug)
      const restRe = new RegExp(
        `fetch\\s*\\(\\s*['"\`][^'"\`]*/api/${e}`,
      )
      if (!restRe.test(file.source)) continue
      if (!/credentials\s*:\s*['"]include['"]/.test(file.source)) {
        add(
          'WARN',
          'C-REST-NO-CREDENTIALS',
          `Collection "${slug}": fetch to /api/${slug} without credentials:'include' — unlock cookies will not be sent`,
          file.rel,
        )
      }
    }
  }
}

/**
 * @param {string} projectRoot
 */
function auditConsumerProject(projectRoot) {
  const root = path.resolve(projectRoot)
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    add('FAIL', 'C-ROOT', `App root not found or not a directory: ${root}`)
    return
  }

  const pkgPath = path.join(root, 'package.json')
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(read(pkgPath))
      if (
        pkg.name === '@clearlyinnovative/payload-plugin-document-password' ||
        pkg.name === 'payload-plugin-document-password'
      ) {
        add(
          'FAIL',
          'C-WRONG-TARGET',
          'Doctor targets apps that *use* the plugin, not the plugin package. Pass your Payload app root.',
        )
        return
      }
    } catch {
      // continue
    }
  }

  const paths = walk(root, (n) => /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(n))
  if (paths.length === 0) {
    add('FAIL', 'C-NO-CODE', `No JS/TS source files found under ${root}`)
    return
  }

  /** @type {CodeFile[]} */
  const files = paths.map((p) => ({
    path: p,
    rel: path.relative(root, p),
    // Comments never count as evidence (neither as leaks nor as gates).
    source: stripComments(read(p)),
  }))
  for (const f of files) collectAliases(f.source)

  const allSource = files.map((f) => f.source).join('\n')
  const collections = extractOptedInCollections(allSource)

  if (
    !/@clearlyinnovative\/payload-plugin-document-password|documentPasswordPlugin/.test(
      allSource,
    )
  ) {
    add(
      'WARN',
      'C-NO-IMPORT',
      'No documentPasswordPlugin import detected — confirm this app uses the plugin',
    )
  }

  if (collections.length === 0) {
    add(
      'FAIL',
      'C-NO-COLLECTIONS',
      'Could not find documentPasswordPlugin({ collections: [...] }). Cannot verify secure collections without opted-in slugs.',
    )
    auditAppGlobals(files, [])
    return
  }

  add(
    'PASS',
    'C-COLLECTIONS',
    `Password-protected collections under audit: ${collections.join(', ')}`,
  )

  auditAppGlobals(files, collections)

  for (const slug of collections) {
    auditCollection(slug, files)
  }

  add(
    'WARN',
    'R-MEDIA',
    'Residual: media/file URLs are not gated by document password — protect uploads separately',
  )
  add(
    'WARN',
    'R-SECRET',
    'Residual: a leaked payload.secret allows forged unlock cookies — rotate and re-lock',
  )
}

/**
 * @param {string[]} argv
 */
function parseArgs(argv) {
  /** @type {{ project: string | null, strictWarn: boolean }} */
  const out = { project: null, strictWarn: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--project') {
      out.project = argv[i + 1] ?? null
      i++
    } else if (a === '--strict-warn') {
      out.strictWarn = true
    } else if (a === '--help' || a === '-h') {
      console.log(`Usage:
  document-password-doctor <app-root>
  node scripts/doctor.mjs --project <app-root> [--strict-warn]

Scans your Payload app: discovers password-protected collections, reviews
their configs, and checks every load/return path for getPasswordGatedDoc
(or gateDocumentAfterRead). Does not audit the plugin package.`)
      process.exit(0)
    } else if (!a.startsWith('-') && out.project === null) {
      out.project = a
    }
  }
  return out
}

/**
 * @param {{ strictWarn: boolean }} opts
 */
function report(opts) {
  const fails = findings.filter((f) => f.severity === 'FAIL')
  const warns = findings.filter((f) => f.severity === 'WARN')
  const passes = findings.filter((f) => f.severity === 'PASS')

  console.log('Document password — consumer security doctor\n')
  console.log(
    'Audits app collections + code paths around secure documents (not the plugin).',
  )
  console.log(
    'NOTE: this is a heuristic aid (source pattern analysis), not a proof of security.\n' +
      'A passing run does not guarantee no leaks; review dynamic collection slugs,\n' +
      'indirect loaders and custom helpers manually.\n',
  )

  for (const f of findings) {
    const loc = f.file ? ` (${f.file})` : ''
    console.log(`${f.severity}\t${f.id}${loc}\n\t${f.message}`)
  }

  console.log(
    `\nSummary: ${passes.length} PASS, ${warns.length} WARN, ${fails.length} FAIL`,
  )

  if (fails.length > 0 || (opts.strictWarn && warns.length > 0)) {
    console.log('doctor failed')
    process.exit(1)
  }
  console.log('doctor passed')
  process.exit(0)
}

const args = parseArgs(process.argv.slice(2))
if (!args.project) {
  console.error(`doctor: missing app root

Usage: node scripts/doctor.mjs --project /path/to/your-payload-app

Scans your app's password-protected collections and the code around them.`)
  process.exit(2)
}

auditConsumerProject(args.project)
report({ strictWarn: args.strictWarn })
