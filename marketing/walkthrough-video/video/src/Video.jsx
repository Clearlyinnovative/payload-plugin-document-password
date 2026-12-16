import { AbsoluteFill, Audio, Easing, Img, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion'
import tl from './timeline.json'

const NAVY = '#0f1828', AMBER = '#ffb454', INK = '#f4f6fa'
const SANS = '-apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif'
const MONO = 'Menlo, monospace', SERIF = 'Georgia, serif'
const ease = Easing.bezier(0.45, 0, 0.25, 1)
const ramp = (f, a, b) => interpolate(f, [a, b], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease })

// stage: the 16:9 window a screenshot or card lives in
const ST = { x: 208, y: 70, w: 1504, h: 846 }

const Shot = ({ s }) => {
  const f = useCurrentFrame()
  const k = ST.w / 1920
  const [fx, fy, fw, fh] = s.focus ?? [0, 0, 1920, 1080]
  const zoom = s.focus ? Math.max(1, Math.min(1.75, 1920 / fw, 1080 / fh)) : 1.05
  const p = ramp(f, 6, Math.min(s.dur - 10, 80))
  const drift = 1 + 0.025 * (f / s.dur)
  const z = (1 + (zoom - 1) * p) * drift
  const cx = 960 + (fx + fw / 2 - 960) * p, cy = 540 + (fy + fh / 2 - 540) * p
  const clamp = (v, max) => Math.min(0, Math.max(v, max))
  const tx = clamp(ST.w / 2 - cx * k * z, ST.w - ST.w * z)
  const ty = clamp(ST.h / 2 - cy * k * z, ST.h - ST.h * z)
  return (
    <div style={{ position: 'absolute', left: ST.x, top: ST.y, width: ST.w, height: ST.h, overflow: 'hidden', borderRadius: 14, background: '#fff', boxShadow: '0 30px 80px rgba(0,0,0,.5)' }}>
      <div style={{ position: 'absolute', width: ST.w, height: ST.h, transformOrigin: '0 0', transform: `translate(${tx}px, ${ty}px) scale(${z})` }}>
        <Img src={staticFile(`shots/${s.img}.png`)} style={{ width: ST.w, height: ST.h }} />
        {(s.marks ?? []).map((m, i) => {
          const at = s.lines[m.at].from
          const o = ramp(f, at + 8, at + 20)
          const [x, y, w, h] = m.box
          const pad = 8
          const below = m.side === 'below' || y * k < 60
          const end = x > 1200 || m.align === 'end'
          const place = m.side === 'right'
            ? { left: '100%', top: '50%', marginLeft: 14, transform: `translateY(-50%) scale(${1 / z})`, transformOrigin: 'left center' }
            : { [end ? 'right' : 'left']: 0, [below ? 'top' : 'bottom']: '100%', margin: '8px 0', transform: `scale(${1 / z})`, transformOrigin: `${end ? 'right' : 'left'} ${below ? 'top' : 'bottom'}` }
          return (
            <div key={i} style={{ position: 'absolute', left: (x - pad) * k, top: (y - pad) * k, width: (w + pad * 2) * k, height: (h + pad * 2) * k, border: `${3 / z + 1}px solid #f08a1c`, borderRadius: 8, boxShadow: '0 0 0 4px rgba(240,138,28,.18)', opacity: o }}>
              {m.label ? (
                <div style={{ position: 'absolute', ...place, whiteSpace: 'nowrap', background: '#f08a1c', color: '#1a1000', font: `700 26px ${SANS}`, padding: '6px 16px', borderRadius: 8 }}>{m.label}</div>
              ) : null}
            </div>
          )
        })}
      </div>
    </div>
  )
}

const active = (s, f) => {
  let cur = null
  for (const h of s.hi ?? []) if (f >= s.lines[h.at].from) cur = h
  return cur
}

const Card = ({ children, heading }) => (
  <div style={{ position: 'absolute', left: ST.x, top: ST.y, width: ST.w, height: ST.h, borderRadius: 14, background: '#182338', border: '1px solid #2c3a55', display: 'flex', flexDirection: 'column' }}>
    <div style={{ padding: '22px 40px', borderBottom: '1px solid #2c3a55', font: `600 28px ${SANS}`, color: '#a9b6cc' }}>{heading}</div>
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 40px' }}>{children}</div>
  </div>
)

const Code = ({ s }) => {
  const f = useCurrentFrame()
  const hi = active(s, f)
  const longest = Math.max(...s.code.map((l) => l.length))
  const size = Math.min(36, Math.floor((ST.w - 120) / (longest * 0.61)))
  return (
    <Card heading={s.heading}>
      {s.code.map((line, i) => {
        const on = hi?.rows.includes(i)
        return (
          <div key={i} style={{ font: `${size}px/1.75 ${MONO}`, whiteSpace: 'pre', minHeight: size * 1.75, padding: '0 16px', borderRadius: 6, borderLeft: `5px solid ${on ? AMBER : 'transparent'}`, background: on ? 'rgba(255,180,84,.14)' : 'transparent', color: line.startsWith('#') ? '#8494ad' : line.startsWith('FAIL') || line === 'doctor failed' ? '#ff8d85' : line.startsWith('PASS') || line === 'doctor passed' ? '#7fdc9a' : INK }}>{line}</div>
        )
      })}
    </Card>
  )
}

const List = ({ s }) => {
  const f = useCurrentFrame()
  const hi = active(s, f)
  return (
    <Card heading={s.heading}>
      {s.items.map((item, i) => (
        <div key={i} style={{ opacity: ramp(f, 4 + i * 6, 16 + i * 6), font: `600 46px/2.4 ${SANS}`, color: hi?.rows.includes(i) ? AMBER : INK, paddingLeft: 40 }}>▪ {item}</div>
      ))}
    </Card>
  )
}

const Caption = ({ lines }) => {
  const f = useCurrentFrame()
  const cur = [...lines].reverse().find((l) => f >= l.from)
  if (!cur) return null
  return (
    <div style={{ position: 'absolute', left: 140, right: 140, top: 936, height: 124, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', font: `500 38px/1.35 ${SANS}`, color: INK }}>{cur.text}</div>
  )
}

const TopBar = ({ ch }) => (
  <div style={{ position: 'absolute', left: ST.x, right: ST.x, top: 20, display: 'flex', justifyContent: 'space-between', font: `600 24px ${SANS}`, color: '#8fa0bb' }}>
    <span style={{ color: AMBER }}>{ch ? `${ch}. ${tl.chapters[ch]}` : 'Walkthrough'}</span>
    <span>Payload document password plugin · 0.1.2</span>
  </div>
)

const Lock = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
    <path d="M30 46V32a20 20 0 0 1 40 0v14" stroke={AMBER} strokeWidth="9" strokeLinecap="round" />
    <rect x="18" y="44" width="64" height="48" rx="10" fill={AMBER} />
    <circle cx="50" cy="64" r="7" fill={NAVY} />
    <rect x="46.5" y="66" width="7" height="14" rx="3" fill={NAVY} />
  </svg>
)

const Center = ({ children }) => (
  <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', color: INK, fontFamily: SANS }}>{children}</AbsoluteFill>
)

const Chapter = ({ s }) => {
  const f = useCurrentFrame()
  return (
    <Center>
      <div style={{ opacity: ramp(f, 0, 12), transform: `translateY(${(1 - ramp(f, 0, 18)) * 24}px)` }}>
        <div style={{ font: `700 30px ${SANS}`, letterSpacing: 6, color: AMBER }}>CHAPTER {s.ch}</div>
        <div style={{ font: `700 86px/1.2 ${SERIF}`, marginTop: 24 }}>{s.title}</div>
      </div>
    </Center>
  )
}

const End = () => (
  <Center>
    <Lock size={140} />
    <div style={{ font: `700 84px ${SERIF}`, margin: '30px 0 20px' }}>One page. One password.</div>
    <div style={{ fontSize: 34, color: '#a9b6cc' }}>Payload document password plugin · not yet published to npm</div>
    <div style={{ font: `600 44px ${MONO}`, color: AMBER, marginTop: 48 }}>[CONTACT-URL]</div>
    <div style={{ height: 120 }} />
  </Center>
)

const Scene = ({ s }) => {
  const f = useCurrentFrame()
  const o = Math.min(ramp(f, 0, 8), 1 - ramp(f, s.dur - 6, s.dur))
  if (s.type === 'chapter') return <AbsoluteFill style={{ opacity: o }}><Chapter s={s} /></AbsoluteFill>
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ opacity: o }}>
        {s.type === 'shot' ? <Shot s={s} /> : s.type === 'code' ? <Code s={s} /> : s.type === 'list' ? <List s={s} /> : <End />}
        {s.type === 'end' ? null : <TopBar ch={s.ch} />}
        <Caption lines={s.lines} />
      </AbsoluteFill>
      {s.lines.map((l) => (
        <Sequence key={l.file} from={l.from} durationInFrames={l.dur + 4} layout="none">
          <Audio src={staticFile(l.file)} />
        </Sequence>
      ))}
    </AbsoluteFill>
  )
}

export const Walkthrough = () => (
  <AbsoluteFill style={{ background: `linear-gradient(160deg, ${NAVY}, #152340)` }}>
    {tl.items.map((s, i) => (
      <Sequence key={i} from={s.from} durationInFrames={s.dur}>
        <Scene s={s} />
      </Sequence>
    ))}
  </AbsoluteFill>
)

export const Thumbnail = () => (
  <AbsoluteFill style={{ background: `linear-gradient(150deg, ${NAVY}, #1c2f55)`, fontFamily: SANS, color: INK }}>
    <div style={{ position: 'absolute', left: 70, top: 90, width: 640 }}>
      <div style={{ font: `700 34px ${SANS}`, color: AMBER, letterSpacing: 3 }}>PAYLOAD CMS 3</div>
      <div style={{ font: `700 108px/1.05 ${SERIF}`, marginTop: 24 }}>Lock just one page</div>
      <div style={{ fontSize: 38, marginTop: 34, color: '#c3cee0' }}>Per-document passwords</div>
    </div>
    <div style={{ position: 'absolute', right: -40, top: 130, width: 560, height: 500, overflow: 'hidden', borderRadius: 24, transform: 'rotate(3deg)', boxShadow: '0 30px 80px rgba(0,0,0,.55)' }}>
      {/* crop of the real lock screen: the form is at x=600 y=175 720x629 */}
      <Img src={staticFile('shots/14-site-lock-screen.png')} style={{ position: 'absolute', width: 1920 * 0.72, left: -(600 * 0.72) + 21, top: -(175 * 0.72) + 24 }} />
    </div>
    <div style={{ position: 'absolute', left: 660, top: 520 }}><Lock size={160} /></div>
  </AbsoluteFill>
)
