/** The sample pages the crew makes on the first screen. Ordinary elements with ordinary listeners: when the crew is done, they work. */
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
const div = (className: string, ...kids: Child[]) => h('div', { className }, ...kids)
const button = (text: string, onclick: () => void, props: Record<string, unknown> = {}) => h('button', { type: 'button', onclick, ...props }, text)
/** A row of buttons of which one is on. */
const choice = (names: string[], label: string, pick: (i: number) => void): HTMLElement => {
  const all = names.map((n, i) => button(n, () => { all.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); pick(i) }, { 'aria-pressed': !i }))
  return h('div', { className: 'choice', role: 'group', 'aria-label': label }, ...all)
}
/** A square cut from corner to corner, in two of the six colours. */
const badge = (a: string, b: string) => h('i', { className: `badge ${a} on-${b}` })

/* ------------------------------------------------------------------ a dashboard */
const SPANS: { name: string; labels: string[]; city: number[]; electric: number[]; facts: [string, string][] }[] = [
  { name: 'Week', labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], city: [310, 342, 298, 365, 401, 268, 214], electric: [188, 205, 176, 240, 262, 331, 297], facts: [['3,897', 'rides'], ['412', 'bikes out'], ['18 min', 'usual ride']] },
  { name: 'Day', labels: ['6', '8', '10', '12', '14', '16', '18', '20', '22'], city: [22, 74, 41, 52, 38, 61, 88, 34, 14], electric: [9, 41, 28, 33, 30, 44, 63, 29, 11], facts: [['712', 'rides'], ['388', 'bikes out'], ['16 min', 'usual ride']] },
  { name: 'Year', labels: ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'], city: [410, 455, 640, 820, 1010, 1190, 1240, 1205, 1060, 830, 560, 430], electric: [180, 210, 330, 470, 640, 850, 930, 910, 720, 510, 300, 220], facts: [['16,120', 'rides'], ['436', 'bikes out'], ['19 min', 'usual ride']] },
]
const DOCKS: [string, number, string][] = [['Harbour', 92, 'sky'], ['Old Mill', 74, 'coral'], ['Museum', 61, 'sun'], ['Station', 48, 'leaf'], ['Park Gate', 33, 'grape']]
function dashboard(): Thing {
  const read = h('output', {}), plot = div('plot')
  const facts = SPANS[0].facts.map((_, i) => div('fact', badge(['sky', 'coral', 'leaf'][i], ['sun', 'ink', 'grape'][i]), h('strong'), h('span')))
  const show = (i: number) => {
    const { labels, city, electric, facts: say } = SPANS[i]
    const top = Math.max(...city.map((v, k) => v + electric[k]))
    const total = [city, electric].map((l) => l.reduce((a, b) => a + b).toLocaleString('en'))
    const tell = (text = `${total[0]} city, ${total[1]} electric`) => { read.textContent = text }
    tell()
    plot.replaceChildren(...labels.map((l, k) => {
      const text = `${l}: ${city[k]} city, ${electric[k]} electric`
      const part = (v: number, c: string) => { const e = h('i', { className: c }); e.style.height = `${(v / top * 100).toFixed(1)}%`; return e }
      const b = h('button', { type: 'button', className: 'bar-day', 'aria-label': text, onclick: () => tell(text), onpointerenter: () => tell(text), onpointerleave: () => tell() }, div('stack', part(electric[k], 'sun'), part(city[k], 'sky')), h('span', {}, l))
      return b
    }))
    facts.forEach((f, k) => { f.children[1].textContent = say[k][0]; f.children[2].textContent = say[k][1] })
  }
  show(0)
  const jobs = ['Flat tyre, bike 118', 'Loose chain, bike 40', 'New lamp, bike 271', 'Stuck brake, bike 92', 'No bell, bike 305'].map((t) => h('label', {}, h('button', { type: 'button', className: 'tick', role: 'checkbox', 'aria-checked': 'false', 'aria-label': t, onclick: (e: MouseEvent) => { const b = e.currentTarget as HTMLElement; b.setAttribute('aria-checked', String(b.getAttribute('aria-checked') !== 'true')) } }), h('span', {}, t)))
  return {
    quiet() {},
    el: div('thing dash',
      h('header', {}, badge('coral', 'sun'), h('h3', {}, 'Harbour Bikes'), choice(SPANS.map((s) => s.name), 'Time span', show)),
      div('facts', ...facts),
      h('section', { className: 'chart' }, div('caption', h('h4', {}, 'Rides'), read), plot),
      h('section', { className: 'docks' }, h('h4', {}, 'Busiest docks'), ...DOCKS.map(([name, v, c]) => { const fill = h('i', { className: c }); fill.style.width = `${v}%`; return div('dock', h('span', {}, name), div('gauge', fill), h('b', {}, String(v))) })),
      h('section', { className: 'fixes' }, h('h4', {}, 'To repair'), ...jobs)),
  }
}

/* ------------------------------------------------------------------ a shop */
const PRINTS: { id: string; name: string; alt: string; price: number; kind: string; tint: string }[] = [
  { id: 'hummingbirds', name: 'Hummingbirds', alt: 'Hummingbirds with green, red and orange feathers among leaves', price: 24, kind: 'Air', tint: 'leaf' },
  { id: 'jellyfish', name: 'Jellyfish', alt: 'Blue and orange jellyfish with long red tentacles', price: 28, kind: 'Sea', tint: 'sky' },
  { id: 'moths', name: 'Moths', alt: 'Moths with spread wings on a dark ground', price: 18, kind: 'Air', tint: 'sun' },
  { id: 'bats', name: 'Bats', alt: 'Faces of bats with large, folded ears', price: 18, kind: 'Air', tint: 'coral' },
]
const basket = new Map<string, number>([['jellyfish', 1]])
function shop(): Thing {
  const lines = div('lines'), total = h('strong'), count = h('output')
  const put = (id: string, d: number) => { const n = (basket.get(id) ?? 0) + d; if (n > 0) basket.set(id, n); else basket.delete(id); draw() }
  const draw = () => {
    const inside = PRINTS.filter((p) => basket.has(p.id))
    const n = inside.reduce((s, p) => s + basket.get(p.id)!, 0)
    lines.replaceChildren(...(inside.length ? inside.map((p) => div('line', h('i', { className: p.tint }), h('span', {}, `${basket.get(p.id)} × ${p.name}`), button('−', () => put(p.id, -1), { 'aria-label': `One ${p.name} fewer` }))) : [h('p', {}, 'Nothing here yet. Add a print.')]))
    total.textContent = `€${inside.reduce((s, p) => s + p.price * basket.get(p.id)!, 0)}`
    count.textContent = `${n} ${n === 1 ? 'print' : 'prints'}`
  }
  draw()
  const cards = PRINTS.map((p) => h('article', { className: `card on-${p.tint}` },
    h('img', { src: `./img/${p.id}.webp`, alt: p.alt, width: 480, height: 670 }),
    div('about', h('h4', {}, p.name), h('span', {}, `€${p.price}`)), button('Add', () => put(p.id, 1), { 'aria-label': `Add ${p.name}` })))
  return {
    quiet() {},
    el: div('thing shop',
      h('header', {}, badge('grape', 'sun'), h('h3', {}, 'Plate shop'), choice(['All', 'Air', 'Sea'], 'Show', (i) => cards.forEach((c, k) => { c.hidden = !!i && PRINTS[k].kind !== ['', 'Air', 'Sea'][i] }))),
      div('shelf', ...cards),
      h('aside', {}, div('caption', h('h4', {}, 'Basket'), count), lines, div('sum', h('span', {}, 'Total'), total), button('Empty', () => { basket.clear(); draw() }))),
  }
}

/* ------------------------------------------------------------------ a week planner */
type Entry = { day: number; from: number; long: number; name: string; tint: string; done?: boolean }
const FIRST = 9, HOURS = 8
const TINTS = ['sky', 'coral', 'sun', 'leaf', 'grape', 'rose']
const seedWeek = (w: number): Entry[] => ([
  [0, 9, 2, 'Sketch poster', 'sky'], [0, 13, 1, 'Lunch, Ada', 'sun'], [0, 15, 2, 'Print test', 'coral'],
  [1, 10, 2, 'Workshop', 'grape'], [1, 14, 2, 'Colour proofs', 'leaf'],
  [2, 9, 1, 'Stand-up', 'sun'], [2, 11, 3, 'Studio day', 'sky'], [2, 15, 1, 'Dentist', 'rose'],
  [3, 10, 1, 'Call Theo', 'coral'], [3, 12, 2, 'Site visit', 'leaf'], [3, 15, 2, 'Layout', 'grape'],
  [4, 9, 2, 'Review', 'rose'], [4, 13, 3, 'Hang the show', 'sky'],
] as [number, number, number, string, string][]).filter((_, i) => !w || (i + w * 7) % 3).map(([day, from, long, name, tint], i) => ({ day: (day + Math.abs(w) * 2) % 5, from, long, name, tint: TINTS[(TINTS.indexOf(tint) + Math.abs(w) + (w ? i : 0)) % 6] }))
const weeks = new Map<number, Entry[]>()
function planner(): Thing {
  const now = new Date(), monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7)
  let week = 0
  // Three days fit a phone. Today is one of them.
  const few = innerWidth < 820 && innerWidth < innerHeight, first = few ? Math.min(2, Math.max(0, (now.getDay() + 6) % 7 - 1)) : 0
  const title = h('h3'), grid = div('week')
  const draw = () => {
    if (!weeks.has(week)) weeks.set(week, seedWeek(week))
    const list = weeks.get(week)!
    const date = (d: number) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + week * 7 + d)
    title.textContent = date(0).toLocaleDateString('en', { month: 'long', year: 'numeric' })
    grid.replaceChildren(
      div('hours', ...Array.from({ length: HOURS }, (_, i) => h('span', {}, String(FIRST + i)))),
      ...['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].slice(first, few ? first + 3 : 5).map((name, i) => {
        const d = first + i
        const free = Array.from({ length: HOURS }, (_, i) => FIRST + i).filter((t) => !list.some((e) => e.day === d && t >= e.from && t < e.from + e.long))
        const at = (el: HTMLElement, from: number, long: number) => { el.style.top = `${(from - FIRST) / HOURS * 100}%`; el.style.height = `${long / HOURS * 100}%`; return el }
        const today = date(d).toDateString() === now.toDateString()
        return div(today ? 'day today' : 'day', div('date', h('span', {}, name), h('b', {}, String(date(d).getDate()))), div('slots',
          ...free.map((t) => at(h('button', { type: 'button', className: 'slot', 'aria-label': `Add on ${name} at ${t}`, onclick: () => { list.push({ day: d, from: t, long: 1, name: 'New plan', tint: TINTS[list.length % 6] }); draw() } }), t, 1)),
          ...list.filter((e) => e.day === d).map((e) => at(h('button', { type: 'button', className: `plan on-${e.tint}`, 'aria-pressed': !!e.done, onclick: () => { e.done = !e.done; draw() } }, h('b', {}, e.name), h('span', {}, `${e.from} to ${e.from + e.long}`)), e.from, e.long))))
      }))
  }
  const go = (d: number) => () => { week += d; draw() }
  draw()
  return {
    quiet() {},
    el: div('thing planner',
      h('header', {}, badge('leaf', 'sun'), title, button('Back', go(-1)), button('Next', go(1))), grid,
      h('footer', {}, h('span', {}, 'Click a free hour to add, a plan to tick it off'), button('Clear done', () => { weeks.set(week, weeks.get(week)!.filter((e) => !e.done)); draw() }))),
  }
}

/* ------------------------------------------------------------------ a beat machine */
let audio: AudioContext | undefined
let hiss: AudioBuffer | undefined
const TRACKS: [string, string][] = [['Kick', 'coral'], ['Snare', 'sun'], ['Clap', 'rose'], ['Hat', 'leaf'], ['Bell', 'sky'], ['Bass', 'grape']]
const BEATS: [string, string[]][] = [
  ['House', ['x...x...x...x...', '....x.......x...', '............x..x', '..x...x...x...x.', '......x.......x.', 'x..x..x...x..x..']],
  ['Broken', ['x.....x...x.....', '....x..x.x..x...', '..............x.', 'x.x.x.x.x.x.x.x.', '...x.......x....', 'x.....x...x..x..']],
  ['Slow', ['x.......x.......', '........x.......', '....x.......x...', 'x...x...x...x...', '..........x...x.', 'x.......x...x...']],
]
function hit(row: number, step: number, at: number): void {
  const ctx = audio!, vol = ctx.createGain()
  vol.connect(ctx.destination)
  const fade = (from: number, secs: number) => { vol.gain.setValueAtTime(from, at); vol.gain.exponentialRampToValueAtTime(0.0001, at + secs) }
  if (row === 0 || row > 3) {
    const o = ctx.createOscillator()
    o.type = row === 4 ? 'square' : row === 5 ? 'triangle' : 'sine'
    o.frequency.setValueAtTime(row === 4 ? 800 : row === 5 ? [55, 65.4, 82.4, 73.4][(step >> 2) % 4] : 150, at)
    if (!row) o.frequency.exponentialRampToValueAtTime(42, at + 0.16)
    fade([0.8, 0, 0, 0, 0.06, 0.35][row], [0.3, 0, 0, 0, 0.13, 0.24][row])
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
  f.type = row === 2 ? 'bandpass' : 'highpass'
  f.frequency.value = [0, 1300, 1700, 7500][row]
  fade([0, 0.35, 0.5, 0.14][row], [0, 0.17, 0.1, 0.05][row])
  n.connect(f).connect(vol)
  n.start(at)
}
const pressed = (b: Element) => b.getAttribute('aria-pressed') === 'true'
const flip = (e: MouseEvent) => { const b = e.currentTarget as HTMLElement; b.setAttribute('aria-pressed', String(!pressed(b))) }
function beats(): Thing {
  const steps = innerWidth < 820 ? 8 : 16 // eight fit a thumb
  let timer = 0, step = 0, next = 0, bpm = 112
  const mutes = TRACKS.map(([name]) => h('button', { type: 'button', className: 'mute', onclick: flip, 'aria-pressed': true, 'aria-label': `${name} on` }, name))
  const pads = TRACKS.map(([name, tint]) => Array.from({ length: steps }, (_, i) => h('button', { type: 'button', className: `pad ${tint}`, onclick: flip, 'aria-pressed': false, 'aria-label': `${name}, step ${i + 1}` })))
  const load = (i: number) => pads.forEach((r, k) => r.forEach((p, s) => p.setAttribute('aria-pressed', String(BEATS[i][1][k][s] === 'x'))))
  load(0)
  const light = (n: number) => pads.forEach((r) => r.forEach((p, i) => p.classList.toggle('now', i === n)))
  const tick = () => {
    // A little ahead of the clock, so the rhythm holds when the page is busy.
    while (next < audio!.currentTime + 0.12) {
      const now = step
      pads.forEach((r, i) => { if (pressed(r[now]) && pressed(mutes[i])) hit(i, now, next) })
      light(now)
      step = (step + 1) % steps
      next += 15 / bpm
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
    el: div('thing beats',
      h('header', {}, badge('sky', 'coral'), h('h3', {}, 'Beats'), choice(BEATS.map((b) => b[0]), 'Pattern', load)),
      div('tracks', ...pads.map((r, i) => div('track-row', mutes[i], div('steps', ...r)))),
      h('footer', {}, play, button('Slower', pace(-8)), speed, button('Faster', pace(8)), button('Clear', () => pads.flat().forEach((p) => p.setAttribute('aria-pressed', 'false'))))),
  }
}

export const THINGS: (() => Thing)[] = [dashboard, shop, planner, beats]
