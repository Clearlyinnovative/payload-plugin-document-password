// Speaks every line with macOS `say`, measures it, then writes src/timeline.json and ../script.md
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chapters, scenes } from './scenes.mjs'
import { meta } from './meta.mjs'

const FPS = 30, VOICE = 'Samantha', RATE = '172'
const CARD = 75, HEAD = 12, GAP = 8, TAIL = 20
mkdirSync('public/vo', { recursive: true })

let t = 0, prevCh = 0
const items = [], starts = []
for (const s of scenes) {
  if (s.ch !== prevCh) {
    starts[s.ch] = t
    items.push({ type: 'chapter', ch: s.ch, title: chapters[s.ch], from: t, dur: CARD })
    t += CARD
    prevCh = s.ch
  }
  let local = HEAD
  const lines = s.lines.map((text, i) => {
    const file = `vo/${s.id}-${i}.m4a`
    execFileSync('say', ['-v', VOICE, '-r', RATE, '-o', `public/${file}`, '--data-format=aac', s.say?.[i] ?? text])
    const secs = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', `public/${file}`]).toString())
    const line = { text, file, from: local, dur: Math.ceil(secs * FPS) }
    local += line.dur + GAP
    return line
  })
  const dur = Math.max(local - GAP + TAIL, 105)
  items.push({ ...s, say: undefined, lines, from: t, dur })
  t += dur
}
starts[0] = 0
writeFileSync('src/timeline.json', JSON.stringify({ fps: FPS, total: t, chapters, items }))

const tc = (f) => `${Math.floor(f / FPS / 60)}:${String(Math.floor(f / FPS) % 60).padStart(2, '0')}`
const stamps = chapters.map((c, i) => `${tc(starts[i])} ${c}`)
const words = scenes.flatMap((s) => s.lines).join(' ').split(/\s+/).length
let md = `# ${meta.title}

YouTube walkthrough of \`@clearlyinnovative/payload-plugin-document-password\` 0.1.2.
Generated from \`video/scenes.mjs\` by \`video/build.mjs\`: edit the scenes, not this file.

- Runtime: ${tc(t)} at 1920x1080, ${FPS} fps
- Narration: synthetic draft (macOS \`say\`, voice ${VOICE}), ${words} words. The voiceover lines below are ready for a human read; captions are burned in.
- Screenshots: \`screenshots/\` (real captures from a throwaway demo app). Code cards show real captured output from \`evidence/\`, shortened with "…".
- Before publishing: replace \`[CONTACT-URL]\`.

## YouTube

**Title:** ${meta.title}

**Description:**

\`\`\`
${meta.description}

Chapters
${stamps.join('\n')}

${meta.cta}
\`\`\`

**Tags:** ${meta.tags.join(', ')}

**Thumbnail:** \`thumbnail.png\`

## Storyboard
`
let n = 0
for (const it of items) {
  if (it.type === 'chapter') { md += `\n### Chapter ${it.ch}: ${it.title}\n\n${tc(it.from)}: title card (${(it.dur / FPS).toFixed(1)} s, no voiceover)\n`; continue }
  n++
  const visual = it.type === 'shot' ? `\`screenshots/${it.img}.png\`. ${it.visual}` : it.type === 'code' ? `Code card: ${it.heading}` : it.type === 'list' ? `List card: ${it.items.join(' / ')}` : 'End card with contact link'
  const callouts = it.type === 'shot' ? (it.marks ?? []).map((m) => `highlight box${m.label ? ` "${m.label}"` : ''} at line ${m.at + 1}`) : (it.hi ?? []).map((h) => `highlight row(s) ${h.rows.map((r) => r + 1).join(', ')} at line ${h.at + 1}`)
  md += `\n#### Scene ${n} (${tc(it.from)} to ${tc(it.from + it.dur)}, ${(it.dur / FPS).toFixed(1)} s)\n\n- Visual: ${visual}\n- Callouts: ${callouts.join('; ') || 'none'}\n- Voiceover:\n${it.lines.map((l, i) => `  ${i + 1}. ${l.text}`).join('\n')}\n`
  if (it.type === 'code') md += `\n\`\`\`\n${it.code.join('\n')}\n\`\`\`\n`
}
writeFileSync('../script.md', md)
console.log('runtime', tc(t), 'words', words)
