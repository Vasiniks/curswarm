import { ARROW, COLORS, curswarm, NAMES, type Options, type Order, type Swarm } from 'curswarm'
import Lenis from 'lenis'
import { paint, prepare } from './paint'
import * as shapes from './shapes'
import { flight, hem, World, type Flock, type Frame } from './world'

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
const $$ = (s: string) => [...document.querySelectorAll<HTMLElement>(s)]
const root = document.documentElement
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const ease = (t: number) => t * t * (3 - 2 * t)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const rest = (ms: number) => new Promise((r) => setTimeout(r, ms))

/* ------------------------------------------------------------------ everything is built */
// This site is a demonstration of motion, so it always plays. The tour has a pause button.
const crew = (target: string | HTMLElement, options: Options = {}) => curswarm(target, { reducedMotion: 'ignore', blueprint: '#0d6bff80', ...options })

const bar = crew('#bar', { cursors: 4, duration: 2.4, flock: 2, blueprint: false })
const hero = crew('.hero', { duration: 4.6, cursors: 8 })
const moves = crew('#moves-in', { duration: 3, cursors: 9, blueprint: '#1b0f3b80' })
const copy = crew('#scrub-copy', { duration: 2.6, cursors: 4, blueprint: '#ffb0dc80' })
const board = crew('#board', { cursors: 9 })
const panel = crew('#panel', { duration: 3, cursors: 7, blueprint: '#1b0f3b80' })
const lab = crew('#lab', { cursors: 12, duration: 4, blueprint: '#ffffff80' })
const start = crew('#start', { duration: 3.6, cursors: 10 })

const demos = $$('.moves .stage').map((el, i) =>
  crew(el, { cursors: [3, 1, 2, 4][i], duration: [3.4, 3.4, 2.6, 3.2][i], seed: i + 3, names: NAMES.slice(i * 3), colors: [COLORS[i], COLORS[i + 4], '#0d6bff', '#9333ff'], blueprint: i === 1 ? '#ffb0dc80' : '#1b0f3b66' }))
let looping = 0
async function loopDemos(on: boolean): Promise<void> {
  const run = ++looping
  if (!on) return
  if (moves.progress < 1) await moves.play()
  demos.forEach(async (d, i) => {
    const live = () => run === looping
    if (!live()) return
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

const clock = $('#clock')
const head = $('#head')
const lanes = $('#lanes')
let laneWidth = 0
function drawLanes(): void {
  lanes.replaceChildren(...board.lanes.map((l) => {
    const row = document.createElement('div')
    row.className = 'lane'
    row.append(...l.steps.map((s) => {
      const el = document.createElement('i')
      el.style.cssText = `left:${s.start * 100}%;width:${(s.end - s.start) * 100}%;background:${l.color}`
      return el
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
  panel.finish()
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

$('#again').addEventListener('click', () => { gust = 1.4; void hero.restart() })
$$('[data-copy]').forEach((b) => {
  const verb = b.querySelector('.verb')!
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy!); verb.textContent = 'Copied'; b.classList.add('ok') }
    catch { verb.textContent = 'Press Ctrl+C'; getSelection()?.selectAllChildren(b.querySelector('code')!) }
    setTimeout(() => { verb.textContent = 'Copy'; b.classList.remove('ok') }, 1600)
  })
})

/* ------------------------------------------------------------------ you */
const pointer = { x: 0.5, y: 0.5, on: 0, seen: false }
const shock = { x: 0, y: 0, r: 0, power: 0 }
let gust = 1 // how wild the air is: 1 when the swarm changes its mind, then calm again
if (fine) {
  const you = $('#you')
  const tag = you.firstElementChild as HTMLElement
  addEventListener('pointermove', (e) => {
    pointer.x = e.clientX / innerWidth
    pointer.y = e.clientY / innerHeight
    pointer.seen = true
    you.style.transform = `translate(${e.clientX}px,${e.clientY}px)`
    you.classList.add('on')
    tag.hidden = !!(e.target as Element).closest?.('a,button,input,label')
  }, { passive: true })
  root.addEventListener('pointerleave', () => { pointer.seen = false; you.classList.remove('on') })
}
addEventListener('pointerdown', (e) => Object.assign(shock, { x: e.clientX / innerWidth, y: e.clientY / innerHeight, r: 0, power: 1 }), { passive: true })

/* ------------------------------------------------------------------ scrolling, by hand or by itself */
const lenis = new Lenis({ lerp: 0.085, respectReducedMotion: false })
const touring = { on: false, y: 0, stop: 0, wait: 0, stops: [] as [number, number][] }
const button = $('#tour')
const say = (text: string) => { button.lastElementChild!.textContent = text; button.classList.toggle('off', !touring.on) }
/** Where the tour goes: a place on the page and how many seconds it takes to get there. */
let plan = (): [number, number][] => [[lenis.limit, lenis.limit / 140]]
function tour(on: boolean): void {
  if (touring.on === on) return
  touring.on = on
  if (on) {
    if (scrollY >= lenis.limit - 4) lenis.scrollTo(0, { immediate: true })
    touring.y = scrollY
    touring.stops = plan()
  }
  say(on ? 'Pause the tour' : 'Play the tour')
}
/** One frame of the tour. Returns the exact, unrounded position. */
function stroll(dt: number): number {
  const { stops } = touring
  let from = 0, i = 0
  while (i < stops.length && touring.y >= stops[i][0] - 0.01) from = stops[i++][0]
  if (i === stops.length) { tour(false); say('Tour again'); return touring.y }
  if (touring.wait > 0) { touring.wait -= dt; return touring.y }
  const [to, secs] = stops[i]
  touring.y = Math.min(to, touring.y + ((to - from) / secs) * dt)
  lenis.scrollTo(touring.y, { immediate: true, force: true })
  button.style.setProperty('--p', String(touring.y / lenis.limit))
  return touring.y
}
button.addEventListener('click', (e) => { e.stopPropagation(); touring.wait = 0; tour(!touring.on) })
// Any sign of a hand on the wheel, and the wheel is yours.
const mine = (e: Event) => { if (!(e.target as Element).closest?.('#tour')) tour(false) }
for (const type of ['wheel', 'touchstart', 'pointerdown'] as const) addEventListener(type, mine, { passive: true, capture: true })
addEventListener('keydown', (e) => { if (!(e.target as Element).closest?.('#tour')) tour(false) })

/* ------------------------------------------------------------------ the world behind the page */
const links = $$('nav a')
const mark = (i: number) => links.forEach((a, n) => { if ((n === i) !== a.hasAttribute('aria-current')) a.toggleAttribute('aria-current', n === i); if (n === i) a.setAttribute('aria-current', 'true') })
interface Sheet { el: HTMLElement; start: number; dwell: number; fall: number; swarms: Swarm[]; seen: boolean }
const KINDS: Frame['kind'][] = ['cave', 'drag', 'cloth', 'fly']

function named(i: number, big = false): HTMLElement {
  const el = document.createElement('div')
  el.className = big ? 'named big' : 'named'
  el.innerHTML = `<svg viewBox="0 0 14 19"><path d="${ARROW}" fill="${COLORS[i % 8]}" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg><span style="background:${['#0d6bff', '#c22c10', '#00774a', '#9333ff', '#8f5d00', '#c9156c', '#00707a', '#5a3bff'][i % 8]}">${NAMES[i]}</span>`
  $('#crew').append(el)
  return el
}
const show = (el: HTMLElement, on: boolean) => { const v = on ? 'visible' : 'hidden'; if (el.style.visibility !== v) el.style.visibility = v }

function startWorld(): boolean {
  root.classList.add('gl')
  const els = [...$$('#stage .sheet'), $('#start')]
  // A page that does not fit its screen would be cut off. Then the plain, stacked site is better.
  if (els.slice(0, 4).some((s) => s.scrollHeight > s.clientHeight + 4)) { root.classList.remove('gl'); return false }

  const probe = document.createElement('canvas').getContext('webgl2')
  const info = probe?.getExtension('WEBGL_debug_renderer_info')
  const software = !!info && /swiftshader|llvmpipe|software|basic render/i.test(String(probe!.getParameter(info.UNMASKED_RENDERER_WEBGL)))
  probe?.getExtension('WEBGL_lose_context')?.loseContext()
  // Without a graphics card this would run at a few frames a second. The plain site stays quick. ?gl asks for it anyway.
  if (software && !new URLSearchParams(location.search).has('gl')) { root.classList.remove('gl'); return false }
  const small = innerWidth < 820
  let world: World
  try { world = new World($<HTMLCanvasElement>('#world'), software ? 700 : small ? 2600 : (navigator.hardwareConcurrency || 8) < 6 ? 4200 : 7000) } catch (e) { console.info('Plain page:', e); root.classList.remove('gl'); return false }

  const n = world.count
  world.learn('arrow', shapes.arrow(n))
  const later: [string, () => shapes.Cloud | Promise<shapes.Cloud>][] = [
    ['jellyfish', () => shapes.plate(n, './img/jellyfish.webp', (r, g, b) => Math.max(r, g, b) - Math.min(r, g, b) > 78 || Math.max(r, g, b) < 70)],
    ['knot', () => shapes.knot(n)],
    ['globe', () => shapes.globe(n)], ['galaxy', () => shapes.galaxy(n)], ['page', () => shapes.page(n)], ['controls', () => shapes.controls(n)],
    ['sliders', () => shapes.sliders(n)], ['tag', () => shapes.tag(n)], ['heart', () => shapes.heart(n)], ['word', () => shapes.word(n, 'curswarm')],
  ]

  const docs = $('#docs')
  const own: Swarm[][] = [[hero], [moves, ...demos], [copy, board], [panel, lab], [start]]
  const sheets: Sheet[] = els.map((el, i) => ({ el, start: 0, dwell: +(el.dataset.dwell ?? 0), fall: +(el.dataset.fall ?? 0), swarms: own[i], seen: i === 0 }))
  const last = sheets.length - 1

  const scratch = document.createElement('canvas')
  const ctx = scratch.getContext('2d', { willReadFrequently: true })! // kept on the CPU: much faster to upload
  let H = 1, W = 1, dpr = 1, end = 0
  /*
   * Every page has two pictures: as it waits (2i) and as it stands when finished (2i + 1).
   * They are made while nothing is changing, so no transition has to wait for one.
   */
  const stale = new Set<number>()
  const staleSheet = (i: number) => { if (i) stale.add(i * 2); if (i < last) stale.add(i * 2 + 1) }
  const put = (w: Swarm, p: number) => { if (w.progress !== p) w.seek(p) }
  const picture = (key: number) => {
    const { el, swarms } = sheets[key >> 1]
    const was = swarms.map((w) => w.progress)
    swarms.forEach((w) => put(w, key & 1))
    paint(el, ctx, W, H, Math.max(1, dpr))
    world.upload(key, scratch)
    stale.delete(key)
    // Same task, so the visitor never sees the detour.
    swarms.forEach((w, k) => put(w, was[k]))
  }
  const settled = (i: number, now: number) => (i < now || (sheets[i].seen && i !== 2) ? 1 : 0)
  /** Bring a page to the state it leaves or waits in, and return its picture. */
  const pose = (i: number, top: boolean): number => {
    const done = top ? 1 : settled(i, -1)
    for (const w of sheets[i].swarms) { w.pause(); put(w, done) }
    if (i === last && done) stale.add(i * 2 + 1)
    const key = i * 2 + done
    if (stale.has(key)) picture(key)
    return key
  }

  const layout = () => {
    W = root.clientWidth
    H = sheets[0].el.clientHeight
    dpr = software ? 0.6 : Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.6e6 / (W * H)))
    scratch.width = Math.round(W * Math.max(1, dpr))
    scratch.height = Math.round(H * Math.max(1, dpr))
    world.resize(W, H, dpr)
    steps = 0
    let y = 0
    for (const s of sheets) { s.start = y; y += (s.dwell + s.fall) * H }
    end = sheets[last].start
    $('#track').style.height = `${end}px`
    sheets.forEach((_, i) => staleSheet(i))
    lenis.resize()
  }

  /* The cursors with names, for the moments that need a hand you can see. */
  const fallers = NAMES.slice(0, 9).map((_, i) => ({ el: named(i), a: (i / 9) * Math.PI * 2 + 0.4, r: 0.3 + (i % 3) * 0.13, late: (i * 0.37) % 1 }))
  const giant = named(5, true)
  const hands = [named(1, true), named(6), named(3)]
  const marquee = $('#marquee')
  const size = marquee.lastElementChild!
  const labels = ['Canvas', 'Moves', 'Scroll', 'Play', 'Docs'].map((t) => { const el = document.createElement('div'); el.className = 'label'; el.textContent = t; $('#crew').append(el); return el })
  const clear = () => [...fallers.map((f) => f.el), giant, ...hands, marquee, ...labels].forEach((el) => show(el, false))

  const dropCursors = (c: number) => {
    const at = weak
    for (const f of fallers) {
      const from = 0.01 + f.late * 0.06
      const go = clamp((c - from - 0.05) / (0.24 + f.late * 0.1))
      const on = c > from && go < 1
      show(f.el, on)
      if (!on) continue
      const arrive = clamp((c - from) / 0.05), e = go * go, a = f.a + e * 5.4
      const r = f.r * (1 - e) * (1 + (1 - arrive) * 2.2)
      f.el.style.transform = `translate(${((at[0] + Math.cos(a) * r * 0.9) * W).toFixed(1)}px,${((at[1] + Math.sin(a) * r) * H).toFixed(1)}px) rotate(${(e * 420 * (f.late > 0.5 ? 1 : -1)).toFixed(1)}deg) scale(${(1.25 * (1 - e * 0.95)).toFixed(3)})`
    }
  }
  /** A giant cursor swings the marquee open. */
  const drag = (c: number): Frame['open'] => {
    const e = clamp((c - 0.05) / 0.88), k = ease(e), s = Math.sin(e * Math.PI * 2) * (1 - e)
    const home = ease(clamp((e - 0.35) / 0.65))
    const l = 0.2 * (1 - home), t = 0.24 * (1 - home)
    const r = Math.max(l, mix(0.2, 1, k) + s * 0.2), b = Math.max(t, mix(0.24, 1, k ** 1.4) - s * 0.09 + s * s * 0.1)
    const w = (Math.min(1, r) - l) * W, h = (Math.min(1, b) - t) * H
    show(marquee, e > 0 && e < 1)
    marquee.style.transform = `translate(${l * W}px,${t * H}px)`
    marquee.style.width = `${w}px`
    marquee.style.height = `${h}px`
    size.textContent = `${Math.round(w)} × ${Math.round(h)}`
    show(giant, true)
    const inn = 1 - ease(clamp(c / 0.05)), out = ease(clamp((c - 0.93) / 0.07))
    giant.style.transform = `translate(${(Math.min(r, 1) + inn * 0.7 + out * 0.2) * W - 4}px,${(Math.min(b, 1) + inn * 0.5 + out * 0.3) * H - 4}px) rotate(${(-s * 22).toFixed(1)}deg)`
    return [l, t, Math.min(1, r), Math.min(1, b)]
  }
  const pull = (c: number, t: number) => hands.forEach((el, i) => {
    const asp = W / H
    const [x, y] = hem(asp, [0.1, 0.8, -0.75][i], c, t, asp)
    show(el, c > 0.02 && c < 0.995)
    el.style.transform = `translate(${(x * W - 14).toFixed(1)}px,${(y * H - 14).toFixed(1)}px) rotate(${(Math.sin(t * 3 + i) * 7).toFixed(1)}deg)`
  })
  const chart = (c: number) => {
    const way = flight(3, c, W / H)
    const a = Math.sin(Math.PI * c) * 1.6 - 0.6
    labels.forEach((el, i) => {
      const [x, y, k] = way.corner(i)
      show(el, a > 0.02)
      el.style.opacity = String(clamp(a))
      el.style.transform = `translate(${(x * W).toFixed(1)}px,${(y * H).toFixed(1)}px) translateY(-60%) scale(${(0.5 + k * 1.2).toFixed(3)})`
    })
  }

  let at = -1 // the page we are resting on
  let going = -1 // the page that is on its way out
  let pages: number[] = [1, 2, 4, 6, 8]
  let slow = 0, steps = 0, prev = 0, t = 0, frozen = false
  let cur = scrollY
  let scene = ''
  const weak: [number, number] = [0.68, 0.5]
  const perches = $$('#docs .perch')
  const perch = $('#perch')

  const rests = (i: number) => {
    if (at === i) return
    at = i
    clear()
    sheets.forEach((s, k) => s.el.classList.toggle('on', k === i))
    docs.classList.toggle('off', i !== last)
    // Slow frames can skip pages altogether, so every other page is put in order here.
    void loopDemos(i === 1)
    sheets.forEach((s, k) => { if (k !== i) for (const w of s.swarms) { w.pause(); put(w, settled(k, i)) } })
    if (i > 1) for (const w of i === 2 ? [copy] : sheets[i].swarms) if (w.progress === 0) void w.play()
    sheets[i].seen = true
  }
  const leaves = (i: number) => {
    // Finish whatever is being built, so the picture is the page you were looking at.
    void loopDemos(false)
    at = -1
    going = i
    clear()
    const next = pose(i + 1, false)
    pages = sheets.map((_, k) => (k <= i ? k * 2 + 1 : k * 2))
    pages[i] = pose(i, true)
    pages[i + 1] = next
    if (KINDS[i] === 'fly') for (const k of [0, 1, 2]) if (stale.has(pages[k])) picture(pages[k])
    sheets.forEach((s) => s.el.classList.remove('on'))
    docs.classList.add('off')
  }

  /* From the screen to the world. */
  const rect = (el: HTMLElement): [number, number, number, number] => {
    const r = el.getBoundingClientRect()
    return [((r.left + r.width / 2) / W * 2 - 1) * (W / H), 1 - (r.top + r.height / 2) / H * 2, r.width / H, r.height / H]
  }
  /** The same, but the cursors stay clear of what is written underneath. */
  const above = (el: HTMLElement, gap: number): [number, number, number, number] => { const [x, y, w, h] = rect(el); return [x, y + gap, w, h - gap] }
  const sit = (name: string, el: HTMLElement, more: Partial<Flock> = {}): Flock => {
    const shape = world.knows(name) ? name : 'arrow'
    const [x, y, w, h] = rect(el)
    return { how: 'shape', shape, at: [x, y, 0.05], scale: Math.min(h, w / world.aspect(shape)) * 0.94, size: small ? 0.042 : 0.036, show: 1, ...more }
  }
  const HERO = ['arrow', 'jellyfish', 'knot']
  const choose = (kind: Frame['kind'], i: number, c: number, open: Frame['open']): Flock => {
    const asp = W / H
    if (kind === 'cave') return { how: 'slabs', size: 0.043, show: c < 0.8 ? 0.72 : 0.3 }
    if (kind === 'cloth') return { how: 'hem', size: 0.045, show: 0.55 }
    if (kind === 'fly') return { how: 'shape', shape: 'galaxy', at: [2.05 * asp * 1.16, -1.3, 0.3], scale: Math.max(4.2, 5.3 * asp), turn: [t * 0.25, 1.35], size: small ? 0.09 : 0.12, show: 1 }
    if (kind === 'drag') {
      const [l, tp, r, b] = open
      return { how: 'around', rects: [[(l + r - 1) * asp, 1 - tp - b, (r - l) * asp, b - tp]], size: 0.045, show: 0.6 * (1 - ease(clamp((c - 0.8) / 0.2))) + 0.05, band: 0.16 }
    }
    if (i === 0) {
      const name = HERO[Math.floor(Math.max(0, t - 3) / 7.5) % HERO.length]
      return sit(name, perch, name === 'arrow' ? { turn: [Math.sin(t * 0.6) * 0.85, Math.sin(t * 0.43) * 0.25] } : { turn: name === 'knot' ? [t * 0.55, Math.sin(t * 0.4) * 0.6] : [Math.sin(t * 0.5) * 0.45, 0.1], size: small ? 0.036 : 0.03 })
    }
    if (i === 1) return { how: 'around', rects: demos.map((d) => above(d.target, small ? 0.03 : 0.05)), size: 0.032, show: small ? 0.2 : 0.34, band: small ? 0.012 : 0.035 }
    if (i === 2) return { how: 'around', rects: [above($('#board'), small ? 0.03 : 0.1)], size: 0.034, show: small ? 0.3 : 0.62, band: small ? 0.03 : 0.1 }
    if (i === 3) return { how: 'around', rects: [rect($('#lab'))], size: 0.034, show: small ? 0.3 : 0.45, band: small ? 0.02 : 0.06 }
    let best = perches[0], near = Infinity
    for (const p of perches) {
      const r = p.getBoundingClientRect()
      if (!r.height) continue
      const d = Math.abs(r.top + r.height / 2 - H / 2)
      if (d < near) { near = d; best = p }
    }
    const name = best.dataset.shape!
    if (name === 'word') return sit(name, best, { turn: [Math.sin(t * 0.5) * 0.12, Math.sin(t * 0.7) * 0.14], size: small ? 0.012 : 0.025 })
    return sit(name, best, { turn: name === 'globe' ? [t * 0.5, 0.35] : [Math.sin(t * 0.7) * 0.6, 0.12], show: name === 'globe' ? 0.6 : 0.75, size: small ? 0.04 : 0.032 })
  }

  const frame = (now: number) => {
    requestAnimationFrame(frame)
    lenis.raf(now)
    const dt = frozen ? 0 : prev ? Math.min(0.25, (now - prev) / 1000) : 1 / 60
    // Six slow frames in a row: this machine needs an easier picture. At most three steps down.
    slow = dt > 0.045 ? slow + 1 : 0
    if (slow > 5 && steps < (software ? 1 : 3) && t > 1) { world.coarser(); steps++; slow = 0 }
    prev = now
    t += dt
    cur = touring.on ? stroll(dt) : Math.max(0, scrollY)

    let i = last
    while (i > 0 && cur < sheets[i].start) i--
    const s = sheets[i]
    const c = s.fall ? clamp((cur - s.start - s.dwell * H) / (s.fall * H)) : 0
    let kind: Frame['kind'] = 'rest'
    let layer = i
    let open: Frame['open'] = [0, 0, 0, 0]
    if (c > 0 && c < 1) {
      kind = KINDS[i]
      if (going !== i) leaves(i)
      if (kind === 'cave') {
        const k = 1 - Math.exp(-dt * 4)
        weak[0] += ((pointer.seen ? mix(0.68, pointer.x, 0.35) : 0.68) - weak[0]) * k
        weak[1] += ((pointer.seen ? mix(0.5, pointer.y, 0.35) : 0.5) - weak[1]) * k
        dropCursors(c)
      } else if (kind === 'drag') open = drag(c)
      else if (kind === 'cloth') pull(c, t)
      else chart(c)
      mark(c > 0.5 ? i + 1 : i)
    } else {
      layer = c >= 1 ? i + 1 : i
      going = -1
      rests(layer)
      if (layer) button.classList.add('small')
      mark(layer)
      if (layer === 2) { const p = clamp((cur - sheets[2].start) / (sheets[2].dwell * H) * 1.12 - 0.02, 0.001); if (Math.abs(p - board.progress) > 1e-5) board.seek(p) }
    }
    const flock = choose(kind, layer, c, open)
    const now_ = kind + layer + (flock.shape ?? '')
    if (now_ !== scene) { scene = now_; if (kind !== 'cave' && t > 0.5) gust = 1 }
    gust *= Math.exp(-dt * 2.2)
    pointer.on += ((pointer.seen ? 1 : 0) - pointer.on) * (1 - Math.exp(-dt * 6))
    shock.r += dt * 2.4
    shock.power *= Math.exp(-dt * 2.6)
    const asp = W / H
    world.render({
      t, dt, kind, layer, c, pages, weak, open, flock, wild: gust,
      doc: layer === last && kind === 'rest' ? clamp((cur - end) / Math.max(1, lenis.limit - end)) * 0.99 : 0,
      pointer: [(pointer.x * 2 - 1) * asp, 1 - pointer.y * 2, pointer.on],
      shock: [(shock.x * 2 - 1) * asp, 1 - shock.y * 2, shock.r, shock.power > 0.02 ? shock.power : 0],
    })
  }

  let idle = 0
  const refreshSoon = (ms = 160) => {
    clearTimeout(idle)
    idle = window.setTimeout(async () => {
      const job = later.shift()
      if (job) { world.learn(job[0], await job[1]()); return refreshSoon(60) }
      if (!stale.size) return
      const free = [...stale].filter((k) => !sheets[k >> 1].swarms.some((w) => w.playing))
      const near = (k: number) => Math.abs((k >> 1) - Math.max(0, at) - 0.4)
      const key = going >= 0 ? undefined : free.sort((a, b) => near(a) - near(b))[0]
      if (key !== undefined) picture(key)
      refreshSoon()
    }, ms)
  }
  const spoil = () => { staleSheet(3); refreshSoon() }
  for (const type of ['input', 'change']) $('#panel').addEventListener(type, spoil)
  $('#sound').addEventListener('click', spoil)

  const go = (i: number, smooth: boolean) => {
    tour(false)
    const to = i ? sheets[i].start + 2 : 0
    lenis.scrollTo(to, smooth ? { duration: 1.2 + Math.abs(to - cur) / H * 0.28, easing: (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2) } : { immediate: true })
  }
  $$('[data-go]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(+a.dataset.go!, true) }))
  // Tabbing into a page takes you there.
  $('#stage').addEventListener('focusin', (e) => {
    const i = sheets.findIndex((s) => s.el.contains(e.target as Node))
    if (i >= 0 && at !== i && going < 0) go(i, false)
  })

  let seenWidth = innerWidth, seenHeight = innerHeight
  addEventListener('resize', () => {
    // Phones resize when the address bar slides away. That is not a new layout.
    if (innerWidth === seenWidth && Math.abs(innerHeight - seenHeight) < 130 && !fine) return
    seenWidth = innerWidth; seenHeight = innerHeight
    const s = sheets.findLast((x) => x.start <= cur) ?? sheets[0]
    const share = (cur - s.start) / H
    layout()
    lenis.scrollTo(s.start + share * H, { immediate: true, force: true })
    touring.y = scrollY
    touring.stops = plan()
    refreshSoon()
  })

  layout()
  // Seconds for each part: a rest on the page, then the way to the next one.
  plan = () => [
    ...sheets.slice(0, last).flatMap((s, i): [number, number][] => [[s.start + s.dwell * H, [2.5, 9, 9, 7][i]], [s.start + (s.dwell + s.fall) * H, [6, 4, 4.5, 6.5][i]]]),
    [end + H * 0.12, 5], [lenis.limit, (lenis.limit - end) / H * 5.5],
  ]
  for (const w of sheets.slice(1).flatMap((s) => s.swarms)) w.seek(0)
  void Promise.all([document.fonts.ready, ...els.map(prepare)]).then(() => { sheets.forEach((_, i) => staleSheet(i)); refreshSoon(500) })
  const hash = ['canvas', 'moves', 'scroll', 'play', 'docs'].indexOf(location.hash.slice(1))
  if (hash > 0) go(hash, false)
  requestAnimationFrame(frame)
  Object.assign(window, { __site: { sheets, stale, later, tour, lenis, freeze: (on: boolean) => { frozen = on }, sharp: () => { steps = 9; world.resize(W, H, 1) }, state: () => ({ at, going, cur, end, H, t, touring: touring.on, steps, count: n }) } })
  return true
}

/* ------------------------------------------------------------------ begin */
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
await Promise.race([document.fonts.ready, rest(1500)])
const flying = startWorld()
if (!flying) {
  // The plain site: the same pages, one after another. Each is still built as it comes into view.
  const raf = (now: number) => { lenis.raf(now); if (touring.on) stroll(1 / 60); requestAnimationFrame(raf) }
  requestAnimationFrame(raf)
  const onSight = (el: HTMLElement, fn: () => void) => new IntersectionObserver((e, o) => { if (e.some((x) => x.intersectionRatio >= 0.2)) { o.disconnect(); fn() } }, { threshold: 0.2 }).observe(el)
  for (const w of [moves, copy, panel, lab, start, ...demos]) w.seek(0)
  onSight(moves.target, () => void loopDemos(true))
  for (const w of [copy, panel, lab, start]) onSight(w.target, () => void w.play())
  board.scrub()
  links.forEach((a, i) => new IntersectionObserver((e) => { if (e[0].isIntersecting) mark(i) }, { rootMargin: '-45% 0px -45% 0px' }).observe($(a.getAttribute('href')!)))
}
for (const el of $$('.doc > section, footer')) crew(el, { autoplay: 'visible', duration: 3, cursors: 8 })
root.classList.remove('waiting')
if (scrollY < 10) {
  void bar.seek(0).play()
  void hero.seek(0).play()
  if (!location.hash) { touring.wait = 7; tour(true) }
}
