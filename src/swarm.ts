import { ATTR, blueprint, caretPath, type LiveJob } from './blueprint.js'
import { drawCursor, drawIBeam, drawRipple, drawSelection, drawTag } from './draw.js'
import { autoCursors, EXIT, jobEnd, jobStart, schedule } from './schedule.js'
import { Sound } from './sound.js'
import type { Events, Options, Point, Step, Timeline } from './types.js'

export const COLORS = ['#0d6bff', '#ff4d2e', '#00a35c', '#9333ff', '#ffb300', '#ff3d9a', '#00a7b5', '#5a3bff']
export const NAMES = ['Ava', 'Ben', 'Cora', 'Dev', 'Elio', 'Finn', 'Gia', 'Hugo', 'Iris', 'Jae', 'Kai', 'Lia']

const PAD = 110
const DRAG = 0.72 // share of a box or media job spent dragging out the frame
const TYPE = 0.14 // share of a text job spent before the first letter

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const out = (t: number) => 1 - (1 - t) ** 3
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

const HIDE = `
[${ATTR}]{transition:none!important}
[${ATTR}=box]{background-color:transparent!important;background-image:none!important;border-color:transparent!important;border-image:none!important;box-shadow:none!important}
[${ATTR}=box]::before,[${ATTR}=box]::after{visibility:hidden!important}
[${ATTR}=box]::marker{color:transparent!important}
[${ATTR}=media]{opacity:0!important}
[${ATTR}=copy],[${ATTR}=copy] *{visibility:hidden!important}
[${ATTR}=type]{color:transparent!important}
::highlight(curswarm){color:transparent;-webkit-text-fill-color:transparent;text-shadow:none;text-decoration-color:transparent}
`

const styled = new WeakSet<Node>()
/** One shared stylesheet per document or shadow root. */
function installStyles(root: HTMLElement): void {
  const scope = root.getRootNode() as Document | ShadowRoot
  if (styled.has(scope) || !('adoptedStyleSheets' in scope)) return
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(HIDE)
  scope.adoptedStyleSheets = [...scope.adoptedStyleSheets, sheet]
  styled.add(scope)
}

const canHighlight = typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight !== 'undefined'
let untyped: Highlight | undefined
function highlight(): Highlight | undefined {
  if (!canHighlight) return
  if (!untyped) CSS.highlights.set('curswarm', (untyped = new Highlight()))
  return untyped
}

interface State {
  /** Last progress applied to the DOM. -1 means untouched. */
  p: number
  ranges?: Range[]
  caret?: ReturnType<typeof caretPath>
  /** Inline styles as they were before the first change. */
  before?: { attr: string | null; css: string; clip: string; move: string; base: [string, string] }
}

export class Swarm {
  readonly target: HTMLElement
  /** The canvas the cursors are drawn on, while there is something to draw. */
  canvas?: HTMLCanvasElement

  private o: Required<Omit<Options, 'layer'>> & { layer?: HTMLElement }
  private jobs: LiveJob[] = []
  private state: State[] = []
  private line: Timeline = { steps: [], lanes: [], built: 0, total: 0 }
  private box = { width: 0, height: 0 }
  private t = 0 // natural seconds
  private primed = false
  private dir = 0
  private raf = 0
  private last = 0
  private waiters: (() => void)[] = []
  private on_ = new Map<keyof Events, Set<(e: never) => void>>()
  private audio = new Sound()
  private pointer: Point = { x: -1e4, y: -1e4 }
  private dodge: Point[] = []
  private resize?: ResizeObserver
  private seen?: IntersectionObserver
  private unscrub?: () => void
  private dead = false
  private preparing?: Promise<void>
  private doneCount = -1
  private thawing: LiveJob['el'][] = []

  constructor(target: string | HTMLElement, options: Options = {}) {
    const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target
    if (!el) throw new Error(`curswarm: nothing on the page matches "${target}"`)
    this.target = el
    this.o = {
      cursors: 'auto', duration: 'auto', order: 'reading', autoplay: false, names: NAMES, colors: COLORS,
      scale: 1, sound: false, shy: true, seed: 7, reducedMotion: 'respect', ...options,
    }
    if (this.o.sound) this.audio.enable(true)
    if (this.o.autoplay && !this.still) {
      this.prime()
      if (this.o.autoplay === 'visible') {
        this.seen = new IntersectionObserver((entries) => {
          if (!entries.some((e) => e.isIntersecting)) return
          this.seen?.disconnect()
          void this.play()
        }, { threshold: 0.25 })
        this.seen.observe(el)
      } else void this.play()
    }
  }

  /** True when the visitor prefers reduced motion and that is being respected. */
  private get still(): boolean {
    return this.o.reducedMotion === 'respect' && matchMedia('(prefers-reduced-motion: reduce)').matches
  }

  /** 0 is an empty canvas, 1 is the finished page. */
  get progress(): number { return this.primed && this.line.total ? this.t / this.line.total : 1 }
  get playing(): boolean { return this.dir !== 0 }
  /** Length of the whole build in seconds. */
  get duration(): number {
    return this.o.duration === 'auto' ? Math.min(12, this.line.total) : Math.max(0.1, this.o.duration)
  }
  /** Who does what, and when. Times run from 0 to 1. Useful for drawing your own timeline. */
  get lanes(): { name: string; color: string; steps: { kind: LiveJob['kind']; start: number; end: number }[] }[] {
    const total = this.line.total || 1
    return this.line.lanes.map((steps, i) => ({
      name: this.name(i), color: this.color(i),
      steps: steps.map((s) => ({ kind: this.jobs[s.job].kind, start: s.start / total, end: s.end / total })),
    }))
  }

  private name(i: number): string { return this.o.names ? this.o.names[i % this.o.names.length] : '' }
  private color(i: number): string { return this.o.colors[i % this.o.colors.length] }

  on<K extends keyof Events>(event: K, fn: (e: Events[K]) => void): () => void {
    let set = this.on_.get(event)
    if (!set) this.on_.set(event, (set = new Set()))
    set.add(fn as (e: never) => void)
    return () => set.delete(fn as (e: never) => void)
  }

  private emit<K extends keyof Events>(event: K, ...e: Events[K] extends void ? [] : [Events[K]]): void {
    this.on_.get(event)?.forEach((fn) => (fn as (e?: unknown) => void)(e[0]))
  }

  /* ------------------------------------------------------------------ playback */

  /** Build the page. Resolves when it is finished, paused or destroyed. */
  async play(): Promise<void> {
    if (this.dead) return
    if (this.still) { this.finish(); this.emit('done'); return }
    if (!this.primed || this.t >= this.line.total) { this.prime(); this.go(0) }
    await this.fonts()
    if (this.dead) return
    return this.run(1)
  }

  /** Take the page apart again, back to an empty canvas. */
  async reverse(): Promise<void> {
    if (this.dead || this.still) return
    if (!this.primed) { this.prime(); this.go(this.line.total) }
    return this.run(-1)
  }

  pause(): this {
    if (this.dir) {
      this.dir = 0
      cancelAnimationFrame(this.raf)
      this.emit('pause')
      this.settle()
    }
    return this
  }

  restart(): Promise<void> { return this.seek(0).play() }

  /** Jump to any moment, 0 to 1. Safe to call on every frame, in either direction. */
  seek(progress: number): this {
    if (this.dead || this.still) return this
    if (!this.primed) this.prime()
    this.go(clamp(progress) * this.line.total)
    return this
  }

  /** Show the finished page now. */
  finish(): this {
    this.pause()
    if (this.primed) this.go(this.line.total)
    return this
  }

  /**
   * Tie the build to scrolling. By default it starts as the target enters the screen and finishes
   * when the target's middle reaches the middle of the screen. Pass your own function to drive it
   * from anything else: it is called on every scroll and returns 0 to 1.
   */
  scrub(progress?: (target: HTMLElement) => number): () => void {
    this.unscrub?.()
    if (this.still) return () => {}
    this.pause()
    const read = progress ?? ((el: HTMLElement) => {
      const r = el.getBoundingClientRect()
      return (innerHeight * 0.9 - r.top) / (innerHeight * 0.4 + r.height / 2)
    })
    let frame = 0
    let shown = clamp(read(this.target))
    this.seek(shown)
    const step = () => {
      frame = 0
      const goal = clamp(read(this.target))
      shown = Math.abs(goal - shown) < 0.0005 ? goal : mix(shown, goal, 0.2)
      this.seek(shown)
      if (shown !== goal) frame = requestAnimationFrame(step)
    }
    const queue = () => { frame ||= requestAnimationFrame(step) }
    addEventListener('scroll', queue, { passive: true })
    addEventListener('resize', queue)
    this.unscrub = () => {
      removeEventListener('scroll', queue)
      removeEventListener('resize', queue)
      cancelAnimationFrame(frame)
      this.unscrub = undefined
    }
    return this.unscrub
  }

  /** Change options at any time. The build is rescheduled and keeps its place. */
  set(options: Options): this {
    Object.assign(this.o, options)
    if (options.sound !== undefined) this.audio.enable(options.sound)
    if (this.primed) this.refresh()
    return this
  }

  /** Measure the page again. Happens by itself when the target changes size. */
  refresh(): this {
    if (!this.primed) return this
    const p = this.progress
    this.release()
    this.measure()
    this.go(p * this.line.total)
    return this
  }

  /** Stop, remove the cursors and leave the page exactly as it was found. */
  destroy(): void {
    if (this.dead) return
    this.pause()
    this.dead = true
    this.unscrub?.()
    this.seen?.disconnect()
    this.resize?.disconnect()
    removeEventListener('pointermove', this.track)
    this.release()
    this.canvas?.remove()
    this.audio.close()
    this.on_.clear()
  }

  /* --------------------------------------------------------------------- setup */

  private fonts(): Promise<void> {
    return (this.preparing ??= document.fonts.status === 'loaded'
      ? Promise.resolve()
      : document.fonts.ready.then(() => { if (!this.dead) this.refresh() }))
  }

  /** Measure and hide, ready to build. */
  private prime(): void {
    if (this.primed) return
    installStyles(this.target)
    this.primed = true
    this.measure()
    this.go(0)
    if (this.o.shy) addEventListener('pointermove', this.track, { passive: true })
    if (!this.resize) {
      this.resize = new ResizeObserver(() => {
        const { width, height } = this.target.getBoundingClientRect()
        if (Math.abs(width - this.box.width) > 1 || Math.abs(height - this.box.height) > 1) this.refresh()
      })
      this.resize.observe(this.target)
    }
  }

  private measure(): void {
    const b = blueprint(this.target)
    this.jobs = b.jobs
    this.box = b
    this.state = b.jobs.map(() => ({ p: -1 }))
    const cursors = this.o.cursors === 'auto' ? autoCursors(b.jobs.length) : clamp(this.o.cursors, 1, 60)
    this.line = schedule(b.jobs, { cursors, order: this.o.order, width: b.width, height: b.height, seed: this.o.seed })
    this.dodge = this.line.lanes.map(() => ({ x: 0, y: 0 }))
    this.doneCount = -1
    this.emit('ready', { jobs: b.jobs.length, cursors })
  }

  /** Undo every change made to the page. */
  private release(): void {
    this.jobs.forEach((_, i) => this.apply(i, 1))
    this.thaw()
    this.jobs = []
    this.state = []
  }

  private track = (e: PointerEvent) => { this.pointer = { x: e.clientX, y: e.clientY } }

  /* ---------------------------------------------------------------------- loop */

  private run(dir: 1 | -1): Promise<void> {
    this.unscrub?.()
    if (this.dir !== dir) {
      this.settle()
      this.dir = dir
      this.last = 0
      cancelAnimationFrame(this.raf)
      this.raf = requestAnimationFrame(this.tick)
      this.emit('play')
    }
    return new Promise((r) => this.waiters.push(r))
  }

  private settle(): void {
    const w = this.waiters
    this.waiters = []
    w.forEach((fn) => fn())
  }

  private tick = (now: number) => {
    if (!this.dir) return
    const dt = this.last ? Math.min(0.25, (now - this.last) / 1000) : 1 / 60
    this.last = now
    const rate = this.line.total / this.duration
    this.go(this.t + dt * rate * this.dir)
    if (!this.dir) return // a listener paused us
    if ((this.dir > 0 && this.t >= this.line.total) || (this.dir < 0 && this.t <= 0)) {
      const built = this.dir > 0
      this.dir = 0
      if (built) this.emit('done')
      this.settle()
      return
    }
    this.raf = requestAnimationFrame(this.tick)
  }

  /** Put the page and the cursors in the state they have at time `t`. */
  private go(t: number): void {
    const { steps, total } = this.line
    this.t = clamp(t, 0, total)
    const origin = this.target.getBoundingClientRect()

    // Read first (caret positions), then write, so the browser lays out at most once.
    let done = 0
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i]
      if (this.t >= s.end) done++
      else if (this.t > s.start && this.jobs[i].kind === 'text' && !this.state[i].caret) {
        this.state[i].caret = caretPath(this.jobs[i], { x: origin.left, y: origin.top })
      }
    }
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i]
      this.apply(i, clamp((this.t - s.start) / (s.end - s.start)))
    }
    this.thaw()
    this.draw(origin)
    if (done !== this.doneCount || this.dir || this.unscrub) {
      this.doneCount = done
      this.emit('progress', { progress: this.progress, done, total: steps.length })
    }
  }

  /* ----------------------------------------------------------------- the page */

  private apply(i: number, p: number): void {
    const s = this.state[i]
    if (s.p === p) return
    const job = this.jobs[i]
    const before = s.p
    s.p = p
    const el = job.el
    if (this.dir > 0) this.hear(job, before, p)

    if (job.kind === 'text') return this.type(job, s, p)

    if (p <= 0) {
      this.restore(el, s)
      el.setAttribute(ATTR, job.kind)
      return
    }
    if (p >= 1) {
      this.restore(el, s)
      if (before === -1) return
      if (el.getAttribute(ATTR) === 'live') el.removeAttribute(ATTR)
      else {
        el.setAttribute(ATTR, 'live')
        this.thawing.push(el)
      }
      return
    }
    if (el.getAttribute(ATTR) !== 'live') el.setAttribute(ATTR, 'live')
    if (job.kind === 'copy') {
      const k = 1 - inOut(clamp((p - 0.12) / 0.8))
      const [bx, by] = this.remember(el, s).base
      el.style.translate = `calc(${bx} + ${(job.master!.x - job.x) * k}px) calc(${by} + ${(job.master!.y - job.y) * k}px)`
    } else if (!job.clipped) {
      const k = 1 - out(clamp(p / DRAG))
      const { clip } = this.remember(el, s)
      // Leave room on the outside so shadows and outlines are not cut off.
      el.style.clipPath = k > 0 ? `inset(-60px ${(job.w * k).toFixed(1)}px ${(job.h * k).toFixed(1)}px -60px)` : clip
    }
  }

  private remember(el: LiveJob['el'], s: State): NonNullable<State['before']> {
    if (!s.before) {
      const [x = '0px', y = '0px'] = getComputedStyle(el).translate.replace('none', '0px').split(' ')
      s.before = { attr: el.getAttribute('style'), css: el.style.cssText, clip: el.style.clipPath, move: el.style.translate, base: [x, y] }
    }
    return s.before
  }

  private restore(el: LiveJob['el'], s: State): void {
    const b = s.before
    if (!b) return
    s.before = undefined
    el.style.clipPath = b.clip
    el.style.translate = b.move
    // Put back the author's exact text, unless something else changed the styles meanwhile.
    if (el.style.cssText !== b.css) return
    // (Reading it first matters: Chrome writes the attribute lazily and would bring it back empty.)
    if (b.attr === null) { if (el.getAttribute('style') !== null) el.removeAttribute('style') }
    else el.setAttribute('style', b.attr)
  }

  /** Elements that skip straight from hidden to done must not set off their own CSS transitions. */
  private thaw(): void {
    if (!this.thawing.length) return
    void this.target.offsetHeight
    for (const el of this.thawing) if (el.getAttribute(ATTR) === 'live') el.removeAttribute(ATTR)
    this.thawing = []
  }

  /** The text stays in the page the whole time. Letters not typed yet are painted transparent. */
  private type(job: LiveJob, s: State, p: number): void {
    const hl = highlight()
    if (!hl) {
      if (p < 0.5) job.el.setAttribute(ATTR, 'type')
      else job.el.removeAttribute(ATTR)
      return
    }
    if (p >= 1) {
      s.ranges?.forEach((r) => hl.delete(r))
      s.ranges = undefined
      return
    }
    if (!s.ranges) {
      s.ranges = job.nodes.map((n) => {
        const r = document.createRange()
        r.selectNodeContents(n)
        return r
      })
      s.ranges.forEach((r) => hl.add(r))
    }
    let left = this.typed(job, p)
    job.nodes.forEach((n, i) => {
      const at = Math.min(left, n.length)
      left -= at
      const r = s.ranges![i]
      if (r.startOffset !== at || r.endOffset !== n.length) { r.setStart(n, at); r.setEnd(n, n.length) }
    })
  }

  private typed(job: LiveJob, p: number): number {
    return Math.round(job.chars * clamp((p - TYPE) / (1 - TYPE)))
  }

  private hear(job: LiveJob, before: number, p: number): void {
    if (!this.audio.on) return
    const pan = ((job.x + job.w / 2) / (this.box.width || 1)) * 2 - 1
    if (before <= 0 && p > 0) this.audio.play('click', pan)
    else if (before < 1 && p >= 1 && job.kind !== 'text') this.audio.play('drop', pan)
    else if (job.kind === 'text' && this.typed(job, before) !== this.typed(job, p)) this.audio.play('key', pan)
  }

  /* -------------------------------------------------------------- the cursors */

  private surface(origin: DOMRect): CanvasRenderingContext2D | undefined {
    // Only as large as the target (plus room for name tags), never larger than the screen.
    const w = Math.round(Math.min(innerWidth, this.box.width + PAD * 2))
    const h = Math.round(Math.min(innerHeight, this.box.height + PAD * 2))
    const visible = origin.bottom > -PAD && origin.top < innerHeight + PAD && this.t > 0 && this.t < this.line.total
    if (!this.canvas) {
      if (!visible) return
      const c = (this.canvas = document.createElement('canvas'))
      c.setAttribute('aria-hidden', 'true')
      c.setAttribute('data-curswarm-ignore', '')
      c.style.cssText = 'position:fixed;left:0;top:0;margin:0;pointer-events:none;z-index:2147483000'
    }
    const c = this.canvas
    if (!visible) { c.remove(); return }
    if (!c.isConnected) (this.o.layer ?? document.body).append(c)
    const dpr = Math.min(2, devicePixelRatio || 1)
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr)
      c.height = Math.round(h * dpr)
      c.style.width = `${w}px`
      c.style.height = `${h}px`
    }
    const left = clamp(origin.left - PAD, 0, innerWidth - w)
    const top = clamp(origin.top - PAD, 0, innerHeight - h)
    c.style.transform = `translate(${left}px,${top}px)`
    const ctx = c.getContext('2d')!
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.setTransform(dpr, 0, 0, dpr, (origin.left - left) * dpr, (origin.top - top) * dpr)
    return ctx
  }

  private draw(origin: DOMRect): void {
    const ctx = this.surface(origin)
    if (!ctx) return
    const lo = -origin.top - 200
    const hi = innerHeight - origin.top + 200
    const poses: { at: Point; press: number; typing: boolean; alpha: number }[] = []

    this.line.lanes.forEach((lane, c) => {
      const color = this.color(c)
      const s = active(lane, this.t)
      if (!s) return
      const job = this.jobs[s.job]
      let at: Point
      let press = 0
      let alpha = 1
      let typing = false

      if (this.t < s.start) {
        at = travel(s, clamp((this.t - s.leave) / (s.start - s.leave || 1)))
      } else if (this.t <= s.end) {
        const p = (this.t - s.start) / (s.end - s.start)
        press = 1
        typing = job.kind === 'text'
        at = this.work(ctx, job, this.state[s.job], p, color)
        const since = (this.t - s.start) / 0.35
        if (since < 1 && !typing) drawRipple(ctx, jobStart(job), since, color)
      } else {
        // Finished: drift off and fade.
        const k = clamp((this.t - s.end) / EXIT)
        const from = jobEnd(job)
        const side = c % 2 ? 1 : -1
        at = { x: from.x + side * 160 * k * k, y: from.y - 240 * k * k }
        alpha = 1 - k
      }
      if (at.y < lo || at.y > hi) return
      // A hand is never perfectly still.
      const n = this.t * 2.1 + c * 1.7
      at = { x: at.x + Math.sin(n) * 1.6, y: at.y + Math.cos(n * 1.3) * 1.6 }
      poses[c] = { at: this.shy(c, at, origin, typing), press, typing, alpha }
    })

    poses.forEach((pose, c) => {
      ctx.globalAlpha = pose.alpha
      if (pose.typing) drawIBeam(ctx, pose.at, this.color(c), this.name(c), this.o.scale)
      else drawCursor(ctx, pose.at, this.color(c), this.name(c), this.o.scale, pose.press)
    })
    ctx.globalAlpha = 1
  }

  /** Step aside for the visitor's pointer. */
  private shy(c: number, at: Point, origin: DOMRect, busy: boolean): Point {
    if (!this.o.shy) return at
    const d = this.dodge[c]
    const dx = at.x - (this.pointer.x - origin.left)
    const dy = at.y - (this.pointer.y - origin.top)
    const dist = Math.hypot(dx, dy)
    const f = !busy && dist < 110 && dist > 0.1 ? ((110 - dist) / 110) * 70 : 0
    d.x = mix(d.x, (dx / (dist || 1)) * f, 0.15)
    d.y = mix(d.y, (dy / (dist || 1)) * f, 0.15)
    return { x: at.x + d.x, y: at.y + d.y }
  }

  /** Draw what a job looks like in progress and return where the hand is. */
  private work(ctx: CanvasRenderingContext2D, job: LiveJob, s: State, p: number, color: string): Point {
    if (job.kind === 'text') {
      const c = s.caret
      if (!c) return { x: job.x, y: job.y + job.h / 2 }
      const i = this.typed(job, p)
      const h = c.h[i] || job.size
      ctx.fillStyle = color
      ctx.fillRect(c.x[i] + 1, c.y[i] + h * 0.06, Math.max(2, job.size / 22), h * 0.88)
      return { x: c.x[i], y: c.y[i] + h * 0.8 }
    }
    if (job.kind === 'copy') {
      const k = inOut(clamp((p - 0.12) / 0.8))
      const m = job.master!
      const x = mix(m.x, job.x, k)
      const y = mix(m.y, job.y, k)
      drawSelection(ctx, x, y, job.w, job.h, color, true)
      // The distance to the original, the way a design tool measures it.
      const ax = m.x + m.w / 2, ay = m.y + m.h / 2, bx = x + job.w / 2, by = y + job.h / 2
      const dist = Math.round(Math.hypot(bx - ax, by - ay))
      if (dist > 24) {
        ctx.setLineDash([4, 4])
        ctx.strokeStyle = color
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(ax, ay)
        ctx.lineTo(bx, by)
        ctx.stroke()
        ctx.setLineDash([])
        drawTag(ctx, `${dist}`, (ax + bx) / 2, (ay + by) / 2 - 9, color, 0.5)
      }
      return { x: x + job.w * 0.6, y: y + job.h * 0.6 }
    }
    const k = out(clamp(p / DRAG))
    const w = job.w * k
    const h = job.h * k
    ctx.globalAlpha = 1 - clamp((p - DRAG) / (1 - DRAG))
    drawSelection(ctx, job.x, job.y, w, h, color, true)
    if (w > 40 && h > 14) drawTag(ctx, `${Math.round(w)} × ${Math.round(h)}`, job.x + w / 2, job.y + h + 6, color, 0.5)
    ctx.globalAlpha = 1
    return { x: job.x + w, y: job.y + h }
  }
}

/** The step a cursor is on, or the last one it finished. */
function active(lane: Step[], t: number): Step | undefined {
  let lo = 0
  let hi = lane.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (lane[mid].end < t) lo = mid + 1
    else hi = mid
  }
  return lane[lo]
}

function travel(s: Step, k: number): Point {
  const e = inOut(k)
  const dx = s.to.x - s.from.x
  const dy = s.to.y - s.from.y
  const len = Math.hypot(dx, dy) || 1
  const b = Math.sin(e * Math.PI) * s.bend
  return { x: s.from.x + dx * e - (dy / len) * b, y: s.from.y + dy * e + (dx / len) * b }
}

/** Point a swarm at an element. */
export function curswarm(target: string | HTMLElement, options?: Options): Swarm {
  return new Swarm(target, options)
}
