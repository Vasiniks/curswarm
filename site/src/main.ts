import { ARROW, COLORS, curswarm, NAMES, type Options, type Order, type Swarm } from 'curswarm'
import Lenis from 'lenis'
import { paint, prepare, widths } from './paint'
import { Mosaic } from './mosaic'
import { Tangram } from './tangram'
import { THINGS, type Thing } from './things'
import { Rulers } from './rulers'
import { fill, learn } from './type'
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
const LIGHT = '#151a2433', DARK = '#ffffff3d' // the plan, on a light and on a dark ground
const crew = (target: string | HTMLElement, options: Options = {}) => curswarm(target, { reducedMotion: 'ignore', blueprint: LIGHT, flock: 0, ...options })

const bar = crew('#bar', { cursors: 1, duration: 2.4, blueprint: false })
const hero = crew('.set', { duration: 3.6, cursors: 3 }) // the headline comes first
const side = crew('.said', { duration: 3, cursors: 1, seed: 3 })
const tabs = crew('.make', { duration: 1.6, cursors: 1, seed: 5 })
// One tile and its copies, a quarter turn further each time, so together they make a pattern.
const quilt = (i: number) => {
  const x = i % 4, y = i >> 2, turn = ((x & 1) ^ (y & 1) ? (y & 1 ? 3 : 1) : y & 1 ? 2 : 0) * 90, [a, b, c] = [['#5aa2ff', '#1d3fae', '#ffc83d'], ['#a98bff', '#4b2f9e', '#ff80b3']][((x >> 1) + (y >> 1)) & 1]
  return `<div><svg viewBox="0 0 40 40"><g transform="rotate(${turn} 20 20)"><path fill="${a}" d="M0 0h40v40H0z"/><path fill="${b}" d="M0 0h40L0 40z"/><path fill="${c}" d="M40 40H20l20-20z"/><path fill="#fff" d="M0 0h20L0 20z"/><path fill="${a}" d="M0 0h10L0 10z"/></g></svg></div>`
}
$('#quilt').innerHTML = Array.from({ length: 24 }, (_, i) => quilt(i)).join('')
const moves = crew('#moves-in', { duration: 3.4, cursors: 4, blueprint: DARK })
const copy = crew('#scrub-copy', { duration: 2.6, cursors: 1 })
const board = crew('#board', { cursors: 4 })
const panel = crew('#panel', { duration: 3, cursors: 2, blueprint: DARK })
const lab = crew('#lab', { cursors: 5, duration: 5, scale: 1.1 })
const start = crew('#start', { duration: 3.6, cursors: 3 })

const demos = $$('.moves .stage').map((el, i) =>
  crew(el, { cursors: [3, 2, 2, 3][i], duration: [6, 5.5, 4.5, 5][i], scale: 0.9, seed: i + 3, names: NAMES.slice(i * 3), colors: [COLORS[i], COLORS[i + 4], '#0d6bff', '#9333ff'], blueprint: DARK }))
let looping = 0
/** All four stand finished. One at a time is taken apart and built again. */
async function loopDemos(on: boolean): Promise<void> {
  const run = ++looping
  const live = () => run === looping
  if (!on) return
  if (moves.progress < 1) await moves.play()
  await Promise.all(demos.map(async (d, i) => { await rest(i * 450); if (live() && d.progress < 1) await d.play() }))
  for (let i = 0; live(); i = (i + 1) % demos.length) {
    await rest(1800)
    if (live()) await demos[i].reverse()
    if (live()) await rest(300)
    if (live()) await demos[i].play()
  }
}

/* ------------------------------------------------------------------ letters, tiles and triangles */
const PAINTS = ['#151a24', '#151a2422', '#5aa2ff', '#ffc83d', '#ff7a5c', '#ffffff', '#a98bff', '#3cc48f']
const mosaic = new Mosaic($('#set'), $('#grips'), [[named(8), COLORS[0]]])
const tangram = new Tangram($<HTMLCanvasElement>('#picture'), ['#151a24', '#151a2430', '#ffffff', '#5aa2ff', '#ff7a5c', '#ffffff', '#151a24'])
const puzzles = $$('.puzzle').map((el) => new Tangram(el as HTMLCanvasElement, PAINTS, +el.dataset.first!))
const rulers = new Rulers($<HTMLCanvasElement>('#rule-x'), $<HTMLCanvasElement>('#rule-y'))
const near = new Set<Element>()
const watch = new IntersectionObserver((list) => list.forEach((e) => near[e.isIntersecting ? 'add' : 'delete'](e.target)), { rootMargin: '15%' })
for (const p of puzzles) watch.observe(p.canvas)
const giant = $('#giant')
watch.observe(giant)
const letters = [...giant.children] as HTMLElement[]
const wide = letters.map(() => 1)
const natural = letters.map((el) => (/[wm]/.test(el.textContent!) ? 1.5 : 1))
/** The last word: every letter takes the room it can get, and more when you are near. */
function squeeze(t: number, dt: number): void {
  const w = giant.clientWidth, h = giant.clientHeight
  const want = letters.map((_, i) => natural[i] + (pointer.on > 0.1 ? 0.9 * Math.exp(-(((pointer.x * 8 - i - 0.5) / 1.1) ** 2)) * pointer.on : 0) + 0.22 * Math.sin(t * 0.6 - i * 0.7))
  want.forEach((v, i) => { wide[i] += (v - wide[i]) * (1 - Math.exp(-dt * 5)) })
  const all = wide.reduce((a, b) => a + b)
  letters.forEach((el, i) => { el.style.flexGrow = wide[i].toFixed(3); fill(el.firstElementChild as HTMLElement, wide[i] / all * w, h, Math.max(8, w * 0.016)) })
}
const settle = () => { learn(); mosaic.measure(); squeeze(0, 0) }
/** Everything on the docs page that moves by itself. */
const play = (t: number, dt: number) => {
  for (const p of puzzles) if (near.has(p.canvas)) p.draw(t)
  if (near.has(giant) && foot.progress === 1 && !foot.playing) squeeze(t, dt)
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
  clock.style.setProperty('--at', progress.toFixed(3)) // never off the edge
  clock.textContent = `${(progress * board.duration).toFixed(1)} s`
})

/* ------------------------------------------------------------------ the bench: things that work */
const wishes = $$('.wish button')
let thing: Thing
let opening = 1500
let making = 0, shift = 0, taken = false
const point = (i: number) => { making = i; wishes.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))) }
const fresh = (i: number) => { thing?.quiet(); point(i); return (thing = THINGS[i]()).el }
$('#bench').append(fresh(0))
const bench = crew('#bench', { cursors: 4, duration: 5.2, scale: 1.2 })
/** One thing after another, until somebody uses one. Then it is theirs. */
async function keepMaking(on: boolean): Promise<void> {
  const run = ++shift
  if (!on) return thing.quiet()
  if (bench.progress < 1) {
    // One after another, so there is one place to look: the headline, the text, then this.
    await rest(opening * 0.6)
    if (run !== shift) return
    if (side.progress < 1) void side.play()
    await rest(opening * 0.4)
    if (run !== shift) return
    opening = 0
    if (tabs.progress < 1) void tabs.play()
    if (taken) return
    await bench.play()
  }
  while (run === shift && !taken) {
    await rest(8000)
    if (run !== shift || taken) return
    if (document.hidden || bench.target.matches(':hover')) continue
    await bench.make(fresh((making + 1) % THINGS.length))
  }
}
for (const type of ['pointerdown', 'focusin']) bench.target.addEventListener(type, () => { taken = true })
wishes.forEach((b, i) => b.addEventListener('click', () => { taken = true; bench.set({ duration: 4 }); void bench.make(fresh(i)) })) // you asked, so no dawdling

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

$('#again').addEventListener('click', () => { gust = 0.4; mosaic.rest(); void hero.restart(); void side.restart(); void tabs.restart(); void bench.restart() })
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
let gust = 0.3 // how wild the air is: 1 when the swarm changes its mind, then calm again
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
addEventListener('pointerdown', (e) => Object.assign(shock, { x: e.clientX / innerWidth, y: e.clientY / innerHeight, r: 0, power: 0.4 }), { passive: true })

/* ------------------------------------------------------------------ scrolling, by hand or by itself */
const lenis = new Lenis({ lerp: 0.085, respectReducedMotion: false })
/** A place on the page, and what has to be finished there before going on. */
interface Stop { y: number; pause?: number; ready?: () => boolean; slow?: number }
const PACE = 0.34, PUSH = 0.45 // screens a second, and how gently it gets there
const touring = { on: false, y: 0, speed: 0, next: 0, still: 0, held: 0, idle: Infinity, stops: [] as Stop[] }
const button = $('#tour')
const say = (text: string) => { button.lastElementChild!.textContent = text; button.classList.toggle('off', !touring.on) }
const done = (...list: Swarm[]) => list.every((w) => w.progress === 1 && !w.playing)
/** Where the page goes by itself. */
let plan = (): Stop[] => [{ y: 0, pause: 0.6, ready: () => done(bench) }, { y: lenis.limit, slow: 0.45 }]
function tour(on: boolean, now = false): void {
  touring.idle = Infinity
  if (touring.on === on) return
  touring.on = on
  if (on) {
    if (scrollY >= lenis.limit - 4) lenis.scrollTo(0, { immediate: true })
    touring.y = scrollY
    touring.stops = plan()
    touring.speed = touring.still = touring.held = 0
    touring.next = touring.stops.findIndex((s) => s.y > touring.y + (now ? 1 : -1))
  }
  say(on ? 'Pause auto-scroll' : 'Auto-scroll')
}
/** One frame of it. Returns the exact, unrounded position. */
function stroll(dt: number): number {
  const s = touring.stops[touring.next], h = innerHeight
  if (!s) { tour(false); say('From the top'); return touring.y }
  const left = s.y - touring.y
  if (left <= 0.5) {
    // Never leave before the crew is done, but do not wait for ever either.
    touring.held += dt
    if (!s.ready || s.ready() || touring.held > 14) touring.still += dt
    if (touring.still < (s.pause ?? 0)) { touring.speed = 0; return touring.y }
    touring.next++
    touring.still = touring.held = 0
    return touring.y
  }
  // Pick up speed gently, keep one pace, and slow down in time for the next stop.
  const top = PACE * (s.slow ?? 1) * h
  touring.speed = Math.min(touring.speed + PUSH * h * dt, Math.max(touring.speed - PUSH * h * dt, top), s.pause ? Math.sqrt(2 * PUSH * h * left) + 4 : Infinity)
  touring.y = Math.min(s.y, touring.y + touring.speed * dt)
  lenis.scrollTo(touring.y, { immediate: true, force: true })
  button.style.setProperty('--p', String(touring.y / lenis.limit))
  return touring.y
}
button.addEventListener('click', (e) => { e.stopPropagation(); tour(!touring.on, true) })
// Any sign of a hand on the wheel, and the wheel is yours. Leave it alone for a while and the page goes on.
const IDLE = 9
const mine = (e: Event) => {
  const el = e.target as Element
  if (el.closest?.('#tour')) return
  const was = touring.on || touring.idle < Infinity
  tour(false)
  // Whoever uses something on the page, or types, is not here for the ride.
  if (was && !(e.type !== 'wheel' && el.closest?.('#stage :is(button, input, label, form, .set, #bench)'))) touring.idle = IDLE
}
for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const) addEventListener(type, mine, { passive: true, capture: true })
addEventListener('pointermove', () => { if (touring.idle < IDLE) touring.idle = IDLE }, { passive: true })
/** Counts down to setting off again. Not in the docs: people read there. */
const wake = (dt: number) => { if (touring.idle < Infinity && !document.hidden && scrollY < $('#docs').offsetTop - 4 && (touring.idle -= dt) < 0) tour(true) }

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
  try { world = new World($<HTMLCanvasElement>('#world'), software ? 400 : small ? 700 : 1500) } catch (e) { console.info('Plain page:', e); root.classList.remove('gl'); return false }

  const docs = $('#docs')
  const own: Swarm[][] = [[hero, side, tabs, bench], [moves, ...demos], [copy, board], [panel, lab], [start]]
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
    settle()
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
  const fallers = NAMES.slice(0, 5).map((_, i) => ({ el: named(i), a: (i / 5) * Math.PI * 2 + 0.4, r: 0.3 + (i % 3) * 0.13, late: (i * 0.37) % 1 }))
  const giant = named(5, true)
  const hands = [named(1), named(6), named(3)]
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
      const arrive = clamp((c - from) / 0.05), e = go * go, a = f.a + e * 2.6
      const r = f.r * (1 - e) * (1 + (1 - arrive) * 2.2)
      f.el.style.transform = `translate(${((at[0] + Math.cos(a) * r * 0.9) * W).toFixed(1)}px,${((at[1] + Math.sin(a) * r) * H).toFixed(1)}px) rotate(${(e * 160 * (f.late > 0.5 ? 1 : -1)).toFixed(1)}deg) scale(${((1 - e * 0.95)).toFixed(3)})`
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
  const rests = (i: number) => {
    if (at === i) return
    at = i
    clear()
    if (i) mosaic.rest()
    sheets.forEach((s, k) => s.el.classList.toggle('on', k === i))
    docs.classList.toggle('off', i !== last)
    // Slow frames can skip pages altogether, so every other page is put in order here.
    void loopDemos(i === 1)
    void keepMaking(i === 0)
    sheets.forEach((s, k) => { if (k !== i) for (const w of s.swarms) { w.pause(); put(w, settled(k, i)) } })
    if (i > 1) for (const w of i === 2 ? [copy] : sheets[i].swarms) if (w.progress === 0) void w.play()
    sheets[i].seen = true
  }
  const leaves = (i: number) => {
    // Finish whatever is being built, so the picture is the page you were looking at.
    void loopDemos(false)
    void keepMaking(false)
    if (!i) { mosaic.rest(); stale.add(1) } // the tiles change all the time, so their picture is taken now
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

  const INK: Flock['tone'] = [0.08, 0.1, 0.2, 0.3], GLOW: Flock['tone'] = [0.72, 0.8, 1, 0.34]
  /** Carrying the page about is work. The rest of the time they are far behind it. */
  const choose = (kind: Frame['kind'], i: number, c: number): Flock => {
    const tone = kind === 'fly' || (i === 1 || i === 3) !== (kind === 'drag' && c > 0.5) ? GLOW : INK
    // Nothing to carry until the slabs come back up, and nothing left to carry once most of them lie.
    if (kind === 'cave') return { how: 'slabs', size: 0.042, show: small ? 0.4 : 0.2, idle: c < 0.5 || c > 0.84 ? 1 : 0, tone: c < 0.1 ? INK : GLOW }
    if (kind === 'cloth') return { how: 'hem', size: 0.042, show: small ? 0.4 : 0.22, idle: 0, tone }
    if (kind === 'fly') return { how: 'mesh', at: [2.05 * (W / H) * 1.16, -1.3, -0.25], scale: 3.4, size: 0.1, show: 0.2, idle: 1, tone }
    return { how: 'mesh', at: [0, 0, -0.02], size: small ? 0.036 : 0.034, show: 0.024, idle: 1, tone }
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
    wake(dt)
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
    if (kind === 'rest' && dt) {
      if (layer === 0) {
        tangram.draw(t, ...mosaic.picture)
        if (hero.progress === 1 && !hero.playing) mosaic.work(dt, t, bench.playing || side.playing)
      } else if (layer === last) play(t, dt)
    }
    const hand = kind === 'rest' && !layer ? mosaic.hand : undefined
    rulers.draw(cur, pointer.seen ? [pointer.x * innerWidth, pointer.y * innerHeight] : hand, pointer.seen ? '#151a24' : COLORS[0])
    const flock = choose(kind, layer, c)
    if (kind + layer !== scene) { scene = kind + layer; if (kind === 'cloth' || kind === 'fly') gust = 0.12 }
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
    idle = window.setTimeout(() => {
      if (!stale.size) return
      const free = [...stale].filter((k) => !(k === 1 && at === 0) && !sheets[k >> 1].swarms.some((w) => w.playing))
      const near = (k: number) => Math.abs((k >> 1) - Math.max(0, at) - 0.4)
      const key = going >= 0 ? undefined : free.sort((a, b) => near(a) - near(b))[0]
      if (key !== undefined) picture(key)
      refreshSoon()
    }, ms)
  }
  const spoil = () => { staleSheet(3); refreshSoon() }
  for (const type of ['input', 'change']) $('#panel').addEventListener(type, spoil)
  $('#sound').addEventListener('click', spoil)
  // What stands on the bench is part of the first page's picture.
  const remade = () => { staleSheet(0); refreshSoon(400) }
  bench.on('done', remade)
  for (const type of ['click', 'pointerup', 'keyup']) bench.target.addEventListener(type, remade)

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
    touring.next = touring.stops.findIndex((x) => x.y > touring.y - 1)
    refreshSoon()
  })

  layout()
  // Every page is looked at when it stands. The way there is always the same pace.
  plan = () => [
    { y: 0, pause: 0.6, ready: () => done(bench) },
    { y: sheets[1].start + 2, pause: 2.6, ready: () => done(moves, ...demos) || looping > 0 && demos.every((d) => d.progress > 0) && moves.progress === 1 },
    { y: sheets[2].start + sheets[2].dwell * H, pause: 1.4 },
    { y: sheets[3].start + 2, pause: 1.8, ready: () => done(panel, lab) },
    { y: end + 2, pause: 2, ready: () => done(start) },
    { y: lenis.limit, slow: 0.45 },
  ]
  for (const w of sheets.slice(1).flatMap((s) => s.swarms)) w.seek(0)
  void Promise.all([document.fonts.ready, widths(), ...els.map(prepare)]).then(() => { sheets.forEach((_, i) => staleSheet(i)); refreshSoon(500) })
  const hash = ['canvas', 'moves', 'scroll', 'play', 'docs'].indexOf(location.hash.slice(1))
  if (hash > 0) go(hash, false)
  requestAnimationFrame(frame)
  Object.assign(window, { __site: { sheets, stale, bench, tour, lenis, freeze: (on: boolean) => { frozen = on; void keepMaking(!on) }, sharp: () => { steps = 9; world.resize(W, H, 1) }, state: () => ({ at, going, cur, end, H, t, touring: touring.on, steps, count: world.count }) } })
  return true
}

/* ------------------------------------------------------------------ begin */
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
await Promise.race([document.fonts.ready, rest(1500)])
settle()
void document.fonts.ready.then(settle)
const foot = crew('footer', { autoplay: 'visible', duration: 2.8, cursors: 2 })
const flying = startWorld()
if (!flying) {
  // The plain site: the same pages, one after another. Each is still built as it comes into view.
  settle()
  addEventListener('resize', settle)
  const raf = (now: number) => { lenis.raf(now); wake(1 / 60); if (touring.on) stroll(1 / 60); rulers.draw(scrollY, pointer.seen ? [pointer.x * innerWidth, pointer.y * innerHeight] : undefined, '#151a24'); tangram.draw(now / 1000, ...mosaic.picture); play(now / 1000, 1 / 60); requestAnimationFrame(raf) }
  requestAnimationFrame(raf)
  const onSight = (el: HTMLElement, fn: () => void) => new IntersectionObserver((e, o) => { if (e.some((x) => x.intersectionRatio >= 0.2)) { o.disconnect(); fn() } }, { threshold: 0.2 }).observe(el)
  for (const w of [moves, copy, panel, lab, start, ...demos]) w.seek(0)
  onSight(moves.target, () => void loopDemos(true))
  new IntersectionObserver((e) => void keepMaking(e[0].isIntersecting)).observe(bench.target)
  for (const w of [copy, panel, lab, start]) onSight(w.target, () => void w.play())
  board.scrub()
  links.forEach((a, i) => new IntersectionObserver((e) => { if (e[0].isIntersecting) mark(i) }, { rootMargin: '-45% 0px -45% 0px' }).observe($(a.getAttribute('href')!)))
}
for (const el of $$('.doc > section')) crew(el, { autoplay: 'visible', duration: 3, cursors: 2 })
root.classList.remove('waiting')
if (scrollY < 10) {
  void bar.seek(0).play()
  void hero.seek(0).play()
  for (const w of [side, tabs, bench]) w.seek(0)
  if (!location.hash) { tour(true) }
}
