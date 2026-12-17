// Cuts the recorded voiceover (voice.mjs) into scenes, or speaks every line with macOS `say` if there is none, then writes src/timeline.json and ../script.md
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { chapters, scenes } from './scenes.mjs'
import { meta } from './meta.mjs'

const FPS = 30, VOICE = 'Samantha', RATE = '185'
const CARD = 75, HEAD = 12, GAP = 8, TAIL = 20
mkdirSync('public/vo', { recursive: true })

const voice = existsSync('voice.mjs') ? (await import('./voice.mjs')).voice : null
const master = 'public/voice/master.wav'
if (voice) {
  mkdirSync('public/voice', { recursive: true })
  // noise reduction and phrase-by-phrase levelling to about -16 LUFS
  execFileSync('python3', ['clean-voice.py', '../voiceover/recording.m4a', master], { stdio: 'inherit' })
}

// one scene's audio: its ranges of the recording, joined, with short fades at the cuts
function fromRecording(s) {
  const v = voice[s.id]
  if (!v) throw new Error(`voice.mjs has no scene ${s.id}`)
  const file = `voice/${s.id}.wav`
  const parts = v.segs.map(([a, b], i) => `[0:a]atrim=${a}:${b},asetpts=PTS-STARTPTS,afade=t=in:d=0.03,afade=t=out:st=${(b - a - 0.05).toFixed(3)}:d=0.05[p${i}]`)
  const join = `${v.segs.map((_, i) => `[p${i}]`).join('')}concat=n=${v.segs.length}:v=0:a=1[out]`
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', master, '-filter_complex', [...parts, join].join(';'), '-map', '[out]', `public/${file}`])
  const length = v.segs.reduce((n, [a, b]) => n + b - a, 0)
  const at = (t) => {
    let before = 0
    for (const [a, b] of v.segs) {
      if (t < b) return Math.round((before + Math.max(0, t - a)) * FPS)
      before += b - a
    }
    throw new Error(`${s.id}: ${t}s is outside the kept audio`)
  }
  const captions = v.captions.map((c) => ({ text: c.text, from: at(c.at) }))
  const lines = s.lines.map((_, i) => {
    const c = v.captions.find((x) => x.line === i)
    if (!c) throw new Error(`${s.id}: no caption marks line ${i}`)
    return { text: c.text, from: at(c.at) }
  })
  return { lines, captions, audio: file, dur: Math.max(Math.ceil(length * FPS) + 8, 75) }
}

function spoken(s) {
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
  return { lines, dur }
}

let t = 0, prevCh = 0
const items = [], starts = []
for (const s of scenes) {
  if (s.ch !== prevCh) {
    starts[s.ch] = t
    items.push({ type: 'chapter', ch: s.ch, title: chapters[s.ch], from: t, dur: CARD })
    t += CARD
    prevCh = s.ch
  }
  const made = voice ? fromRecording(s) : spoken(s)
  const { dur } = made
  items.push({ ...s, say: undefined, ...made, from: t })
  t += dur
}
starts[0] = 0
writeFileSync('src/timeline.json', JSON.stringify({ fps: FPS, total: t, chapters, items }))

const tc = (f) => `${Math.floor(f / FPS / 60)}:${String(Math.floor(f / FPS) % 60).padStart(2, '0')}`
const stamps = chapters.map((c, i) => `${tc(starts[i])} ${c}`)
const said = (s) => voice?.[s.id].captions.map((c) => c.text) ?? s.lines
const words = scenes.flatMap(said).join(' ').split(/\s+/).length
let md = `# ${meta.title}

YouTube walkthrough of \`@clearlyinnovative/payload-plugin-document-password\`.
Generated from \`video/scenes.mjs\` by \`video/build.mjs\`: edit the scenes, not this file.

- Runtime: ${tc(t)} at 1920x1080, ${FPS} fps
- Narration: ${voice ? 'recorded voiceover (`voiceover/recording.m4a`, cuts in `video/voice.mjs`)' : `synthetic draft (macOS say, voice ${VOICE})`}, ${words} words. No captions are burned into the picture; the lines below are what the voiceover says.
- Screenshots: \`screenshots/\` (real captures from a throwaway demo app). Code cards show real captured output from \`evidence/\`, shortened with "…".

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
  const visual = it.type === 'opener' ? `Animated opening screen. ${it.visual}` : it.type === 'shot' ? `\`screenshots/${it.img}.png\`. ${it.visual}` : it.type === 'code' ? `Code card: ${it.heading}` : it.type === 'list' ? `List card: ${it.items.join(' / ')}` : 'End card with npm page and contact link'
  const callouts = it.type === 'shot' ? (it.marks ?? []).map((m) => `highlight box${m.label ? ` "${m.label}"` : ''} at beat ${m.at + 1}`) : (it.hi ?? []).map((h) => `highlight row(s) ${h.rows.map((r) => r + 1).join(', ')} at beat ${h.at + 1}`)
  md += `\n#### Scene ${n} (${tc(it.from)} to ${tc(it.from + it.dur)}, ${(it.dur / FPS).toFixed(1)} s)\n\n- Visual: ${visual}\n- Callouts: ${callouts.join('; ') || 'none'}\n- Voiceover:\n${(it.captions ?? it.lines).map((l, i) => `  ${i + 1}. ${l.text}`).join('\n')}\n`
  if (it.type === 'code') md += `\n\`\`\`\n${it.code.join('\n')}\n\`\`\`\n`
}
writeFileSync('../script.md', md)
console.log('runtime', tc(t), 'words', words)
