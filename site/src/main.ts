import { ARROW, COLORS, curswarm, NAMES, type Order, type Swarm } from 'curswarm'
import { Cave, type Look, type Rgb } from './cave'
import { paint, prepare } from './paint'

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
const root = document.documentElement
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))

/* ------------------------------------------------------------------ the arrow */
const SHAPE = ['1', '11', '111', '1111', '11111', '111111', '1111111', '11111', '11011', '10011', '00001']
const mosaic = $('#mosaic')
SHAPE.forEach((row, y) => [...row].forEach((on, x) => {
  if (on !== '1') return
  const i = document.createElement('i')
  i.style.gridArea = `${y + 1} / ${x + 1}`
  const accent: Record<string, string> = { '2,1': '#0d6bff', '4,2': '#ff4d2e', '5,4': '#ffd23d', '6,1': '#ffb0dc', '6,5': '#00a35c', '8,3': '#9333ff', '3,3': '#ff7f3a', '10,4': '#0d6bff' }
  const c = accent[`${y},${x}`]
  if (c) i.style.background = c
  mosaic.append(i)
}))
const tiles = [...mosaic.children] as HTMLElement[]
if (fine && !still) {
  const press = (e?: PointerEvent) => {
    const at = tiles.map((t) => [t.offsetLeft + t.offsetWidth / 2, t.offsetTop + t.offsetHeight / 2])
    const o = mosaic.getBoundingClientRect()
    tiles.forEach((t, i) => {
      const dx = e ? at[i][0] - (e.clientX - o.left) : 1e4
      const dy = e ? at[i][1] - (e.clientY - o.top) : 0
      const k = Math.exp(-(dx * dx + dy * dy) / 9000)
      t.style.transform = k > 0.02 ? `translateZ(${-240 * k}px) rotateX(${(dy * k * 0.35).toFixed(1)}deg) rotateY(${(-dx * k * 0.35).toFixed(1)}deg)` : ''
    })
  }
  mosaic.addEventListener('pointermove', press)
  mosaic.addEventListener('pointerleave', () => press())
}

/* ------------------------------------------------------------------ the swarms */
const hero = curswarm('.hero', { duration: 5.2, cursors: 10 })

const demos = [...document.querySelectorAll<HTMLElement>('.moves .stage')].map((el, i) =>
  curswarm(el, { cursors: [3, 1, 2, 4][i], duration: [3.4, 3.4, 2.6, 3.2][i], seed: i + 3, names: NAMES.slice(i * 3), colors: [COLORS[i], COLORS[i + 4], '#0d6bff', '#9333ff'] }))
let looping = 0
const rest = (ms: number) => new Promise((r) => setTimeout(r, ms))
function loopDemos(on: boolean): void {
  const run = ++looping
  if (!on || still) return
  demos.forEach(async (d, i) => {
    const live = () => run === looping
    if (d.progress > 0) { await rest(1400 + i * 300); if (live()) await d.reverse() }
    else await rest(i * 260)
    while (live()) {
      await d.play()
      if (live()) await rest(2200)
      if (live()) await d.reverse()
      if (live()) await rest(350)
    }
  })
}

const board = curswarm('#board', { cursors: 8, scale: 1 })
const clock = $('#clock')
const head = $('#head')
const lanes = $('#lanes')
let laneWidth = 0
function drawLanes(): void {
  lanes.replaceChildren(...board.lanes.map((l) => {
    const row = document.createElement('div')
    row.className = 'lane'
    row.append(...l.steps.map((s) => {
      const bar = document.createElement('i')
      bar.style.cssText = `left:${s.start * 100}%;width:${(s.end - s.start) * 100}%;background:${l.color}`
      return bar
    }))
    return row
  }))
  laneWidth = lanes.clientWidth
}
board.on('ready', drawLanes)
board.on('progress', ({ progress }) => {
  head.style.transform = `translateX(${progress * laneWidth}px)`
  clock.textContent = `${(progress * board.duration).toFixed(1)} s`
})

/* ------------------------------------------------------------------ the lab */
const lab = curswarm('#lab', { cursors: 12, duration: 4 })
const words = $<HTMLInputElement>('#words')
const cursors = $<HTMLInputElement>('#cursors')
const seconds = $<HTMLInputElement>('#seconds')
const title = $('#lab-title')
const order = () => document.querySelector<HTMLInputElement>('[name=order]:checked')!.value as Order
function describe(): void {
  for (const r of [cursors, seconds]) {
    const share = (r.valueAsNumber - +r.min) / (+r.max - +r.min)
    r.parentElement!.style.setProperty('--v', `${share * 100}%`)
    $(`#${r.id}-out`).textContent = r.value
  }
  const extra = order() === 'reading' ? '' : `\n  order: '${order()}',`
  $('#recipe').textContent = `curswarm('#hero', {\n  cursors: ${cursors.value},\n  duration: ${seconds.value},${extra}\n}).play()`
}
function buildLab(): void {
  lab.finish()
  title.textContent = words.value.trim() || 'Say something'
  // Long lines get smaller type, so every message fits its box.
  title.style.setProperty('--fit', String(clamp(170 / Math.max(18, title.textContent.length), 3.6, 7.2)))
  lab.set({ cursors: cursors.valueAsNumber, duration: seconds.valueAsNumber, order: order() })
  void lab.refresh().restart()
}
$('#panel').addEventListener('input', (e) => { describe(); if (e.target !== words) buildLab() })
words.addEventListener('change', buildLab)
$('#panel').addEventListener('submit', (e) => { e.preventDefault(); buildLab() })
$('#back').addEventListener('click', () => void lab.reverse())
$('#sound').addEventListener('click', (e) => {
  const b = e.currentTarget as HTMLElement
  const on = b.getAttribute('aria-pressed') !== 'true'
  b.setAttribute('aria-pressed', String(on))
  b.textContent = on ? 'Sound on' : 'Sound off'
  lab.set({ sound: on })
  if (on) void lab.restart()
})
describe()

$('#again').addEventListener('click', () => void hero.restart())
document.querySelectorAll<HTMLElement>('[data-copy]').forEach((b) => {
  const verb = b.querySelector('.verb')!
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy!); verb.textContent = 'Copied'; b.classList.add('ok') }
    catch { verb.textContent = 'Press Ctrl+C'; getSelection()?.selectAllChildren(b.querySelector('code')!) }
    setTimeout(() => { verb.textContent = 'Copy'; b.classList.remove('ok') }, 1600)
  })
})

/* ------------------------------------------------------------------ you */
const pointer = { x: 0.5, y: 0.5, seen: false }
if (fine) {
  const you = $('#you')
  const tag = you.firstElementChild!
  addEventListener('pointermove', (e) => {
    pointer.x = e.clientX / innerWidth
    pointer.y = e.clientY / innerHeight
    pointer.seen = true
    you.style.transform = `translate(${e.clientX}px,${e.clientY}px)`
    you.classList.add('on')
    const t = e.target as Element
    const label = t.closest?.('.mosaic') ? 'Push' : t.closest?.('a,button,input,label') ? '' : 'You'
    if (tag.textContent !== label) tag.textContent = label
    ;(tag as HTMLElement).hidden = !label
  }, { passive: true })
  root.addEventListener('pointerleave', () => you.classList.remove('on'))
}

/* ------------------------------------------------------------------ the footer */
const giant = $('#giant')
giant.append(...[...'curswarm'].map((c) => Object.assign(document.createElement('span'), { textContent: c })))
if (fine && !still) {
  const letters = [...giant.children] as HTMLElement[]
  const width = letters.map(() => 78)
  let goal = width.slice()
  let raf = 0
  const ease = () => {
    raf = 0
    let moving = false
    letters.forEach((l, i) => {
      width[i] += (goal[i] - width[i]) * 0.14
      if (Math.abs(goal[i] - width[i]) > 0.2) moving = true
      l.style.setProperty('--w', width[i].toFixed(1))
    })
    if (moving) raf = requestAnimationFrame(ease)
  }
  const aim = (x?: number) => {
    // Widths always add up to the same total, so the word never overflows.
    const n = letters.length
    const w = letters.map((_, i) => (x === undefined ? 1 : 0.35 + 2 * Math.exp(-(((i + 0.5) / n - x) ** 2) * 34)))
    const sum = w.reduce((a, b) => a + b)
    goal = w.map((v) => clamp((v / sum) * n * 78, 50, 150))
    raf ||= requestAnimationFrame(ease)
  }
  giant.addEventListener('pointermove', (e) => aim(e.clientX / innerWidth))
  giant.addEventListener('pointerleave', () => aim())
}

/* ------------------------------------------------------------------ falling through */
interface Sheet { el: HTMLElement; bg: Rgb; light: boolean; start: number; dwell: number; fall: number; look: Look; swarms: Swarm[]; seen: boolean }

const LOOKS: Look[] = [
  { slab: [84, 84], thick: 0.12, spin: 3.2, at: [0.66, 0.52] },
  { slab: [190, 62], thick: 0.09, spin: 2.2, at: [0.4, 0.55] },
  { slab: [58, 150], thick: 0.1, spin: 2.8, at: [0.62, 0.45] },
  { slab: [120, 120], thick: 0.2, spin: 1.8, at: [0.5, 0.5] },
]
const links = [...document.querySelectorAll<HTMLElement>('nav a')]
const mark = (i: number) => links.forEach((a, n) => (n === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')))

function startCave(): boolean {
  const canvas = $<HTMLCanvasElement>('#cave')
  const docs = $('#docs')
  const track = $('#track')
  let cave: Cave
  try { cave = new Cave(canvas) } catch { return false }
  root.classList.add('caving')

  const els = [...document.querySelectorAll<HTMLElement>('#stage .sheet'), $('#start')]
  const own: Swarm[][] = [[hero], demos, [board], [lab], []]
  const sheets: Sheet[] = els.map((el, i) => ({
    el, start: 0, dwell: +(el.dataset.dwell ?? 0), fall: +(el.dataset.fall ?? 0), look: LOOKS[i],
    bg: (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) ?? ['0', '0', '0']).slice(0, 3).map((v) => +v / 255) as Rgb,
    light: el.id === 'scroll', swarms: own[i], seen: i === 0,
  }))
  // A sheet that does not fit its screen would be cut off. Then the plain, stacked page is better.
  if (sheets.some((s) => s.el.scrollHeight > s.el.clientHeight + 4)) { root.classList.remove('caving'); return false }

  const scratch = document.createElement('canvas')
  const ctx = scratch.getContext('2d', { alpha: false, willReadFrequently: true })! // kept on the CPU: much faster to upload
  let H = 1, W = 1, dpr = 1, end = 0
  /*
   * Every sheet has two pictures: as it waits below (2i) and as it stands when finished (2i + 1).
   * They are made while nothing moves, so a fall never has to wait for one.
   */
  const stale = new Set<number>()
  const staleSheet = (i: number) => { if (sheets[i].swarms.length && i) stale.add(i * 2); stale.add(i * 2 + 1) }
  const picture = (key: number) => {
    const { el, swarms } = sheets[key >> 1]
    const was = swarms.map((w) => w.progress)
    swarms.forEach((w, n) => { if (was[n] !== (key & 1)) w.seek(key & 1) })
    paint(el, ctx, W, H, dpr)
    cave.upload(key, scratch)
    stale.delete(key)
    // Same task, so the visitor never sees the detour.
    swarms.forEach((w, n) => { if (was[n] !== (key & 1)) w.seek(was[n]) })
  }
  /** Bring a sheet to the state it falls or waits in, and return its picture. */
  const pose = (i: number, top: boolean): number => {
    const s = sheets[i]
    const done = !s.swarms.length || top || (s.seen && i !== 2) ? 1 : 0
    for (const w of s.swarms) { w.pause(); if (w.progress !== done) w.seek(done) }
    const key = i * 2 + done
    if (stale.has(key)) picture(key)
    return key
  }

  const layout = () => {
    W = root.clientWidth
    H = sheets[0].el.clientHeight
    dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(5.2e6 / (W * H)))
    scratch.width = Math.round(W * dpr)
    scratch.height = Math.round(H * dpr)
    cave.resize(W, H, dpr)
    steps = 0
    let y = 0
    for (const s of sheets) { s.start = y; y += (s.dwell + s.fall) * H }
    end = sheets[sheets.length - 1].start
    track.style.height = `${end}px`
    sheets.forEach((_, i) => staleSheet(i))
  }

  /* Cursors that are standing there when the floor goes. */
  const fallers = NAMES.slice(0, 9).map((name, i) => {
    const el = document.createElement('div')
    el.className = 'faller'
    el.innerHTML = `<svg viewBox="0 0 14 19"><path d="${ARROW}" fill="${COLORS[i % 8]}" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg><span style="background:${['#0d6bff', '#c22c10', '#00774a', '#9333ff', '#8f5d00', '#c9156c', '#00707a', '#5a3bff'][i % 8]}">${name}</span>`
    $('#fallers').append(el)
    return { el, a: (i / 9) * Math.PI * 2 + 0.4, r: 0.3 + (i % 3) * 0.13, late: (i * 0.37) % 1 }
  })
  const dropCursors = (c: number, at: [number, number]) => {
    for (const f of fallers) {
      const from = 0.02 + f.late * 0.12
      const go = clamp((c - from - 0.08) / (0.42 + f.late * 0.2))
      const shown = c > from && go < 1
      f.el.style.visibility = shown ? 'visible' : 'hidden'
      if (!shown) continue
      const arrive = clamp((c - from) / 0.08)
      const e = go * go
      const a = f.a + e * 3.4
      const r = f.r * (1 - e) * (1 + (1 - arrive) * 2.2)
      const x = (at[0] + Math.cos(a) * r * 0.9) * W
      const y = (at[1] + Math.sin(a) * r) * H
      f.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${(e * 300 * (f.late > 0.5 ? 1 : -1)).toFixed(1)}deg) scale(${(1.25 * (1 - e * 0.95)).toFixed(3)})`
    }
  }

  let cur = scrollY
  let raf = 0
  let last = 0
  let at = -1 // the sheet we are resting on
  let falling = -1 // the sheet that is giving way
  let pair: [number, number] = [0, 0]
  let slow = 0, steps = 0
  let slip = 0 // how far the docs scrolled on while the last fall was still settling
  const weak: [number, number] = [0.5, 0.5]

  const rests = (i: number) => {
    if (at === i) return
    at = i
    sheets.forEach((s, n) => s.el.classList.toggle('on', n === i))
    docs.classList.toggle('off', i !== sheets.length - 1)
    // Slow frames can skip layers altogether, so every other layer is put in order here.
    loopDemos(i === 1)
    sheets.forEach((s, n) => {
      if (n === i) return
      const done = n < i || (s.seen && n !== 2) ? 1 : 0
      for (const w of s.swarms) { w.pause(); if (w.progress !== done) w.seek(done) }
    })
    if (i === 3 && lab.progress === 0) void lab.play()
    sheets[i].seen = true
  }
  const leaves = (i: number) => {
    // Finish whatever is being built, so the picture that falls is the page you were looking at.
    loopDemos(false)
    at = -1
    falling = i
    pair = [pose(i, true), pose(i + 1, false)]
    sheets.forEach((s) => s.el.classList.remove('on'))
    docs.classList.add('off')
  }

  const frame = (now: number) => {
    raf = 0
    const dt = last ? Math.min(0.25, (now - last) / 1000) : 1 / 60
    const goal = Math.max(0, scrollY)
    const landed = at === sheets.length - 1 && goal >= end
    cur = landed ? goal : cur + (goal - cur) * (1 - Math.exp(-dt * 8.5))
    if (Math.abs(goal - cur) < 0.4) cur = goal

    let i = sheets.length - 1
    while (i > 0 && cur < sheets[i].start) i--
    const s = sheets[i]
    const c = s.fall ? clamp((cur - s.start - s.dwell * H) / (s.fall * H)) : 0

    if (c > 0 && c < 1) {
      if (falling !== i) { leaves(i); canvas.classList.add('on') }
      // Six slow frames in a row: this machine needs an easier picture. At most three steps down.
      slow = dt > 0.045 ? slow + 1 : 0
      if (slow > 5 && steps < 3) { cave.coarser(); steps++; slow = 0 }
      const hold = pointer.seen ? 0.3 : 0
      const k = 1 - Math.exp(-dt * 4)
      weak[0] += (s.look.at[0] * (1 - hold) + pointer.x * hold - weak[0]) * k
      weak[1] += (s.look.at[1] * (1 - hold) + pointer.y * hold - weak[1]) * k
      cave.render(...pair, c, weak, s.look, s.bg, sheets[i + 1].bg)
      dropCursors(c, weak)
      const near = c > 0.5 ? i + 1 : i
      mark(near)
      $('.bar').classList.toggle('light', sheets[near].light)
    } else {
      const here = c >= 1 ? i + 1 : i
      if (falling >= 0) {
        falling = -1
        canvas.classList.remove('on')
        fallers.forEach((f) => (f.el.style.visibility = 'hidden'))
        if (here === sheets.length - 1) slip = goal - Math.max(cur, end)
      }
      rests(here)
      mark(here)
      $('.bar').classList.toggle('light', sheets[here].light)
      $('.bar').classList.toggle('solid', cur > end + H * 0.05)
      if (here === 2) board.seek(clamp((cur - sheets[2].start) / (sheets[2].dwell * H) * 1.12 - 0.04))
    }
    if (slip) {
      slip = Math.abs(slip) < 0.5 ? 0 : slip * Math.exp(-dt * 8.5)
      docs.style.transform = slip ? `translateY(${slip}px)` : ''
    }
    last = now
    if (cur !== goal || slip) raf = requestAnimationFrame(frame)
    else last = 0
  }
  const wake = () => { raf ||= requestAnimationFrame(frame) }

  let idle = 0
  const refreshSoon = () => {
    clearTimeout(idle)
    idle = window.setTimeout(() => {
      if (!stale.size) return
      const busy = (k: number) => sheets[k >> 1].swarms.some((w) => w.playing)
      const near = (k: number) => Math.abs((k >> 1) - Math.max(0, at) - 0.4)
      const key = falling >= 0 || cur !== scrollY || hero.playing ? undefined : [...stale].filter((k) => !busy(k)).sort((a, b) => near(a) - near(b))[0]
      if (key !== undefined) picture(key)
      refreshSoon()
    }, 120)
  }
  const spoil = (i: number) => { staleSheet(i); refreshSoon() }
  $('#panel').addEventListener('input', () => spoil(3))
  $('#panel').addEventListener('change', () => spoil(3))
  $('#sound').addEventListener('click', () => spoil(3))

  const go = (i: number, smooth: boolean) =>
    scrollTo({ top: i ? sheets[i].start + 2 : 0, behavior: smooth ? 'smooth' : 'instant' })
  document.querySelectorAll<HTMLElement>('[data-go]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(+a.dataset.go!, true) }))
  // Tabbing into a sheet takes you there.
  $('#stage').addEventListener('focusin', (e) => {
    const i = sheets.findIndex((s) => s.el.contains(e.target as Node))
    if (i >= 0 && at !== i && falling < 0) go(i, false)
  })

  let seenWidth = innerWidth, seenHeight = innerHeight
  addEventListener('resize', () => {
    // Phones resize when the address bar slides away. That is not a new layout.
    if (innerWidth === seenWidth && Math.abs(innerHeight - seenHeight) < 130 && !fine) return
    seenWidth = innerWidth; seenHeight = innerHeight
    const s = sheets.findLast((x) => x.start <= cur) ?? sheets[0]
    const share = (cur - s.start) / H
    layout()
    scrollTo({ top: s.start + share * H, behavior: 'instant' })
    refreshSoon()
    wake()
  })
  addEventListener('scroll', wake, { passive: true })

  layout()
  for (const w of [board, lab, ...demos]) w.seek(0)
  void Promise.all([document.fonts.ready, ...els.map(prepare)]).then(() => {
    sheets.forEach((_, i) => staleSheet(i))
    refreshSoon()
  })
  const hash = ['canvas', 'moves', 'scroll', 'play', 'docs'].indexOf(location.hash.slice(1))
  if (hash > 0) go(hash, false)
  cur = scrollY
  wake()
  Object.assign(window, { __cave: { sheets, stale, state: () => ({ at, falling, cur, end, H }) } })
  return true
}

/* ------------------------------------------------------------------ begin */
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
await Promise.race([document.fonts.ready, rest(1500)])
const caving = !still && startCave()
if (!caving) {
  // The plain page: the same sheets, one after another.
  if (!still) {
    demos.forEach((d) => { d.seek(0); new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); void d.play() } }, { threshold: 0.4 }).observe(d.target) })
    board.scrub()
  } else drawLanes()
  document.querySelectorAll<HTMLElement>('nav a').forEach((a, i) => new IntersectionObserver((e) => { if (e[0].isIntersecting) { mark(i); $('.bar').classList.toggle('light', i === 2) } }, { rootMargin: '-45% 0px -45% 0px' }).observe($(a.getAttribute('href')!)))
}
if (scrollY < 10 && !still) { root.classList.remove('waiting'); hero.seek(0); void hero.play() }
else root.classList.remove('waiting')
