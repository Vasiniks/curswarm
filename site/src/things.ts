/** What the crew makes on the first screen. Ordinary elements with ordinary listeners: when the crew is done, they work. */
import { paint } from './paint'

export interface Thing { el: HTMLElement; /** Stop anything that plays. */ quiet(): void }
type Child = Node | string
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (k in el && k !== 'role') (el as unknown as Record<string, unknown>)[k] = v
    else el.setAttribute(k, String(v))
  }
  el.append(...kids)
  return el
}
const button = (text: string, onclick: (e: MouseEvent) => void, props: Record<string, unknown> = {}) => h('button', { type: 'button', onclick, ...props }, text)
const save = (cv: HTMLCanvasElement, name: string) => cv.toBlob((b) => {
  if (!b) return
  const url = URL.createObjectURL(b)
  h('a', { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
})

/* ------------------------------------------------------------------ a drum machine */
let audio: AudioContext | undefined
let hiss: AudioBuffer | undefined
function hit(row: number, at: number): void {
  const ctx = audio!
  const vol = ctx.createGain()
  vol.connect(ctx.destination)
  const fade = (from: number, secs: number) => { vol.gain.setValueAtTime(from, at); vol.gain.exponentialRampToValueAtTime(0.0001, at + secs) }
  if (row === 0 || row === 3) {
    const o = ctx.createOscillator()
    o.type = row ? 'square' : 'sine'
    o.frequency.setValueAtTime(row ? 800 : 150, at)
    if (!row) o.frequency.exponentialRampToValueAtTime(42, at + 0.16)
    fade(row ? 0.07 : 0.8, row ? 0.13 : 0.3)
    o.connect(vol)
    o.start(at)
    o.stop(at + 0.32)
    return
  }
  if (!hiss) {
    hiss = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate)
    const d = hiss.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter()
  n.buffer = hiss
  f.type = 'highpass'
  f.frequency.value = row === 1 ? 1300 : 7500
  fade(row === 1 ? 0.35 : 0.16, row === 1 ? 0.17 : 0.05)
  n.connect(f).connect(vol)
  n.start(at)
}

function drums(): Thing {
  const beat = ['x...x..x', '..x...x.', 'xxxxxxxx', '......x.']
  let timer = 0, step = 0, next = 0, bpm = 108
  const flip = (e: MouseEvent) => { const b = e.currentTarget as HTMLElement; b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')) }
  const rows = ['Kick', 'Snare', 'Hat', 'Bell'].map((name, r) => h('div', { className: 'track-row' }, h('span', {}, name),
    ...[...beat[r]].map((c, i) => h('button', { type: 'button', className: 'pad', onclick: flip, 'aria-pressed': c === 'x', 'aria-label': `${name}, step ${i + 1}` }))))
  const pads = rows.map((r) => [...r.querySelectorAll('.pad')])
  const light = (n: number) => pads.forEach((r) => r.forEach((p, i) => p.classList.toggle('now', i === n)))
  const tick = () => {
    // A little ahead of the clock, so the rhythm holds when the page is busy.
    while (next < audio!.currentTime + 0.12) {
      const now = step
      pads.forEach((r, i) => { if (r[now].getAttribute('aria-pressed') === 'true') hit(i, next) })
      light(now)
      step = (step + 1) % 8
      next += 30 / bpm
    }
  }
  const quiet = () => { clearInterval(timer); timer = 0; light(-1); play.textContent = 'Play' }
  const play = button('Play', () => {
    if (timer) return quiet()
    audio ??= new AudioContext()
    void audio.resume()
    step = 0
    next = audio.currentTime + 0.06
    timer = window.setInterval(tick, 25)
    play.textContent = 'Stop'
  }, { className: 'main' })
  const speed = h('output', {}, `${bpm} bpm`)
  const pace = (d: number) => () => { bpm = Math.min(180, Math.max(60, bpm + d)); speed.textContent = `${bpm} bpm` }
  return {
    quiet,
    el: h('div', { className: 'thing drums' },
      h('header', {}, h('h3', {}, 'Drum machine'), play),
      h('div', { className: 'tracks' }, ...rows),
      h('footer', {}, button('Slower', pace(-8)), speed, button('Faster', pace(8)), button('Clear', () => pads.flat().forEach((p) => p.setAttribute('aria-pressed', 'false'))))),
  }
}

/* ------------------------------------------------------------------ a calendar */
const marked = new Set<string>()
function calendar(): Thing {
  const today = new Date()
  let month = new Date(today.getFullYear(), today.getMonth(), 1)
  const title = h('h3'), year = h('span'), days = h('div', { className: 'days' })
  const draw = () => {
    const y = month.getFullYear(), m = month.getMonth()
    title.textContent = month.toLocaleDateString('en', { month: 'long' })
    year.textContent = String(y)
    const count = new Date(y, m + 1, 0).getDate()
    days.replaceChildren(...Array.from({ length: count }, (_, i) => {
      const key = `${y}-${m}-${i + 1}`
      const b = button(String(i + 1), () => {
        if (!marked.delete(key)) marked.add(key)
        b.setAttribute('aria-pressed', String(marked.has(key)))
      }, { 'aria-pressed': marked.has(key) })
      if (key === `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`) b.setAttribute('aria-current', 'date')
      if (!i) b.style.gridColumnStart = String((month.getDay() + 6) % 7 + 1)
      return b
    }))
  }
  const go = (d: number) => () => { month = new Date(month.getFullYear(), month.getMonth() + d, 1); draw() }
  draw()
  return {
    quiet() {},
    el: h('div', { className: 'thing calendar' },
      h('header', {}, h('div', {}, title, year), button('Back', go(-1)), button('Next', go(1))),
      h('div', { className: 'week' }, ...['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => h('span', {}, d))),
      days),
  }
}

/* ------------------------------------------------------------------ a sketchpad */
const INKS: [string, string][] = [['Ink', '#0d0d10'], ['Blue', '#1a3cff'], ['Red', '#ff4d1c'], ['Green', '#00a35c'], ['Pink', '#ff3d9a']]
const strokes: { ink: string; at: [number, number][] }[] = []
function sketchpad(): Thing {
  let ink = INKS[1][1]
  const cv = h('canvas', { 'data-paint': '', 'aria-label': 'Drawing paper' })
  const c = cv.getContext('2d')!
  const hint = h('p', {}, 'Draw something')
  const draw = () => {
    const w = cv.width, k = w / 100
    c.clearRect(0, 0, w, cv.height)
    c.lineCap = c.lineJoin = 'round'
    c.lineWidth = 1.5 * k
    for (const s of strokes) {
      c.strokeStyle = s.ink
      c.beginPath()
      s.at.forEach(([x, y], i) => (i ? c.lineTo(x * k, y * k) : c.moveTo(x * k, y * k)))
      if (s.at.length === 1) c.lineTo(s.at[0][0] * k + 0.1, s.at[0][1] * k)
      c.stroke()
    }
    hint.style.visibility = strokes.length ? 'hidden' : ''
  }
  const spot = (e: PointerEvent): [number, number] => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.width * 100] }
  let down = false
  cv.addEventListener('pointerdown', (e) => { down = true; cv.setPointerCapture(e.pointerId); strokes.push({ ink, at: [spot(e)] }); draw() })
  cv.addEventListener('pointermove', (e) => { if (down) { strokes.at(-1)!.at.push(...(e.getCoalescedEvents?.() ?? [e]).map(spot)); draw() } })
  for (const type of ['pointerup', 'pointercancel']) cv.addEventListener(type, () => { down = false })
  new ResizeObserver(() => {
    const w = Math.round(cv.clientWidth * 2), hh = Math.round(cv.clientHeight * 2)
    if (w && (cv.width !== w || cv.height !== hh)) { cv.width = w; cv.height = hh; draw() }
  }).observe(cv)
  const inks = INKS.map(([name, color]) => {
    const b = h('button', { type: 'button', className: 'ink', 'aria-label': name, 'aria-pressed': color === ink, onclick: () => { ink = color; inks.forEach((x) => x.setAttribute('aria-pressed', String(x === b))) } })
    b.style.background = color
    return b
  })
  return {
    quiet() {},
    el: h('div', { className: 'thing sketch' },
      h('div', { className: 'paper-pad' }, hint, cv),
      h('footer', {}, h('div', { className: 'inks' }, ...inks),
        button('Undo', () => { strokes.pop(); draw() }),
        button('Save', () => {
          const out = h('canvas', { width: cv.width, height: cv.height }), o = out.getContext('2d')!
          o.fillStyle = '#fff'
          o.fillRect(0, 0, cv.width, cv.height)
          o.drawImage(cv, 0, 0)
          save(out, 'sketch.png')
        }, { className: 'main' }))),
  }
}

/* ------------------------------------------------------------------ a poster */
const PLATES = [
  ['hummingbirds', 'Small wings', 'Hummingbirds with green, red and orange feathers among leaves', '#ffcf00'],
  ['jellyfish', 'Soft bodies', 'Blue and orange jellyfish with long red tentacles', '#eceef2'],
  ['moths', 'Night shift', 'Moths with spread wings on a dark ground', '#ff4d1c'],
  ['bats', 'All ears', 'Faces of bats with large, folded ears', '#ffcf00'],
]
function poster(): Thing {
  let at = 0
  const img = h('img', { src: `./img/${PLATES[0][0]}.webp`, alt: PLATES[0][2], width: 680, height: 954 })
  const title = h('h3', { contentEditable: 'true', spellcheck: false, role: 'textbox', 'aria-label': 'Poster title' }, PLATES[0][1])
  title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); title.blur() } })
  title.addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData?.getData('text/plain').replace(/\s+/g, ' ') ?? '') })
  const print = h('div', { className: 'print' }, img, title)
  const frame = h('div', { className: 'frame' }, print)
  return {
    quiet() {},
    el: h('div', { className: 'thing poster' }, frame,
      h('footer', {}, h('span', {}, 'Click the title to change it'),
        button('Next plate', () => {
          const old = PLATES[at], now = PLATES[(at = (at + 1) % PLATES.length)]
          img.src = `./img/${now[0]}.webp`
          img.alt = now[2]
          print.style.background = now[3]
          if (title.textContent === old[1]) title.textContent = now[1]
        }),
        button('Save', () => {
          const { width, height } = frame.getBoundingClientRect(), k = 1600 / width
          const cv = h('canvas', { width: 1600, height: Math.round(height * k) })
          paint(frame, cv.getContext('2d')!, width, height, k)
          save(cv, 'poster.png')
        }, { className: 'main' }))),
  }
}

export const THINGS: (() => Thing)[] = [drums, calendar, sketchpad, poster]
