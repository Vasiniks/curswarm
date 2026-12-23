/**
 * The first screen: words in tiles. Every few seconds a hand moves one of the dividers and the
 * letters fill the new room. You can drag them too.
 */
import { fill } from './type'

type Key = 'a' | 'c' | 'd' | 'y1' | 'y2' | 'y3'
const RANGE: Record<Key, [number, number]> = { a: [0.55, 0.8], c: [0.48, 0.74], d: [0.36, 0.62], y1: [0.18, 0.3], y2: [0.44, 0.55], y3: [0.7, 0.81] }
const NAME: Record<Key, string> = { a: 'A swarm, of', c: 'builds, picture', d: 'your, page', y1: 'first and second line', y2: 'second and third line', y3: 'third and fourth line' }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const inOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
/** Pull, go a little too far, and settle. */
const tug = (t: number) => { const k = inOut(Math.min(1, t / 0.82)); return k + Math.sin(clamp((t - 0.62) / 0.38, 0, 1) * Math.PI) * 0.015 }

interface Hand { el: HTMLElement; color: string; phase: 'go' | 'pull' | 'rest'; t: number; key: Key; x: number; y: number; fx: number; fy: number; from: number; to: number; along: number }

export class Mosaic {
  private v: Record<Key, number> = { a: 0.72, c: 0.6, d: 0.46, y1: 0.22, y2: 0.5, y3: 0.76 }
  private w = 1
  private h = 1
  private rows: HTMLElement[]
  private words: HTMLElement[]
  private grips = new Map<Key, HTMLElement>()
  private hands: Hand[]
  private held?: Key
  private calm = 0
  private left = 0
  private top = 0
  /** Room for the picture in the third row. */
  picture: [number, number] = [0, 0]

  constructor(private set: HTMLElement, layer: HTMLElement, hands: [HTMLElement, string][]) {
    this.rows = [...set.children] as HTMLElement[]
    this.words = [...set.querySelectorAll('b')]
    this.hands = hands.map(([el, color], i) => ({ el, color, phase: 'rest', t: 0, key: i ? 'y2' : 'a', x: -90, y: 200 + i * 300, fx: 0, fy: 0, from: 0, to: 0, along: 0.5 }))
    for (const key of Object.keys(this.v) as Key[]) {
      const el = document.createElement('div')
      const flat = key[0] === 'y'
      el.className = flat ? 'grip flat' : 'grip'
      el.tabIndex = 0
      el.setAttribute('role', 'separator')
      el.setAttribute('aria-orientation', flat ? 'horizontal' : 'vertical')
      el.setAttribute('aria-label', `Divider: ${NAME[key]}`)
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); this.held = key; el.classList.add('live') })
      el.addEventListener('pointermove', (e) => {
        if (this.held !== key) return
        const r = set.getBoundingClientRect()
        this.put(key, flat ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width)
      })
      for (const type of ['pointerup', 'pointercancel']) el.addEventListener(type, () => { this.held = undefined; this.calm = 5; el.classList.remove('live') })
      el.addEventListener('keydown', (e) => {
        const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]
        if (!d) return
        e.preventDefault()
        this.calm = 5
        this.put(key, this.v[key] + d * 0.02)
      })
      layer.append(el)
      this.grips.set(key, el)
    }
  }

  measure(): void {
    this.w = this.set.clientWidth
    this.h = this.set.clientHeight
    const a = this.set.getBoundingClientRect(), b = this.set.closest('.sheet')!.getBoundingClientRect()
    this.left = a.left - b.left
    this.top = a.top - b.top
    this.apply()
  }

  private put(key: Key, to: number): void {
    // By hand, a divider goes nearly anywhere. Rows keep a little height.
    const [lo, hi] = key === 'y1' ? [0.07, this.v.y2 - 0.07] : key === 'y2' ? [this.v.y1 + 0.07, this.v.y3 - 0.07] : key === 'y3' ? [this.v.y2 + 0.07, 0.93] : [0.14, 0.86]
    this.v[key] = clamp(to, lo, hi)
    this.apply()
  }

  private apply(): void {
    const { v, w, h } = this
    const ys = [0, v.y1, v.y2, v.y3, 1].map((y) => Math.round(y * h))
    const cut = (k: Key) => Math.round(v[k] * w)
    this.set.style.gridTemplateRows = [0, 1, 2, 3].map((i) => `${ys[i + 1] - ys[i]}px`).join(' ')
    const cols: number[][] = [[cut('a'), w - cut('a')], [w], [cut('c'), w - cut('c')], [cut('d'), w - cut('d')]]
    this.rows.forEach((r, i) => { r.style.gridTemplateColumns = cols[i].map((c) => `${c}px`).join(' ') })
    const pad = Math.max(5, Math.min(w, h) * 0.03)
    const tall = (i: number) => ys[i + 1] - ys[i]
    const [a, of, cursors, builds, your, page] = this.words
    const s = [fill(a, cols[0][0], tall(0), pad), fill(of, cols[0][1], tall(0), pad), fill(cursors, w, tall(1), pad), fill(builds, cols[2][0], tall(2), pad), fill(your, cols[3][0], tall(3), pad), fill(page, cols[3][1], tall(3), pad)]
    this.picture = [cols[2][1], tall(2)]
    const say = { a: s[0], c: s[3], d: s[4], y1: 0, y2: 0, y3: 0 }
    for (const [key, el] of this.grips) {
      const row = { a: 0, c: 2, d: 3 }[key as 'a']
      el.style.transform = row === undefined ? `translate(0,${ys[+key[1]]}px)` : `translate(${cut(key)}px,${ys[row]}px)`
      if (row !== undefined) el.style.height = `${tall(row)}px`
      el.dataset.say = row === undefined ? `${tall(+key[1] - 1)} px` : `width ${Math.round(say[key as 'a'])}%`
      el.setAttribute('aria-valuenow', String(Math.round(v[key] * 100)))
    }
  }

  /** Where a hand holds a divider. */
  private spot(h: Hand): [number, number] {
    const row = { a: 0, c: 2, d: 3 }[h.key as 'a']
    if (row === undefined) return [h.along * this.w, this.v[h.key] * this.h]
    const ys = [0, this.v.y1, this.v.y2, this.v.y3, 1]
    return [this.v[h.key] * this.w, (ys[row] + (ys[row + 1] - ys[row]) * h.along) * this.h]
  }

  /** Where the hand is on the screen, while it is out. */
  get hand(): [number, number] | undefined { const h = this.hands.find((x) => x.el.style.visibility === 'visible'); return h && [h.x + this.left, h.y + this.top] }

  /** One frame of the crew at work. While somebody else is busy, no new move is started. */
  work(dt: number, t: number, busy: boolean): void {
    this.calm = Math.max(0, this.calm - dt)
    for (const h of this.hands) {
      h.t += dt
      if (h.phase === 'rest') {
        if (h.t > 2.6 && !busy && !this.held && !this.calm) {
          const others = this.hands.filter((o) => o !== h && o.phase !== 'rest').map((o) => o.key)
          const free = (Object.keys(this.v) as Key[]).filter((k) => k !== h.key && !others.includes(k))
          h.key = free[Math.floor(Math.random() * free.length)]
          const [lo, hi] = RANGE[h.key], now = this.v[h.key]
          // Always a move you can see: over to the far half.
          h.to = now > (lo + hi) / 2 ? lo + Math.random() * (hi - lo) * 0.35 : hi - Math.random() * (hi - lo) * 0.35
          h.along = 0.25 + Math.random() * 0.5
          Object.assign(h, { phase: 'go', t: 0, fx: h.x, fy: h.y })
        }
      } else if (h.phase === 'go') {
        const [x, y] = this.spot(h), k = Math.min(1, h.t / 1.2), e = inOut(k), bow = Math.sin(e * Math.PI) * 0.22
        h.x = h.fx + (x - h.fx) * e + (y - h.fy) * bow
        h.y = h.fy + (y - h.fy) * e - (x - h.fx) * bow
        if (k === 1) { h.phase = 'pull'; h.t = 0; h.from = this.v[h.key]; this.mark(h, true) }
      } else {
        const k = Math.min(1, h.t / 2)
        if (this.held) { h.phase = 'rest'; h.t = 0; this.mark(h, false); continue }
        this.put(h.key, h.from + (h.to - h.from) * tug(k));
        [h.x, h.y] = this.spot(h)
        if (k === 1) { h.phase = 'rest'; h.t = 0; this.mark(h, false) }
      }
      const idle = h.phase === 'rest' ? 1 : 0
      h.el.style.visibility = 'visible'
      h.el.style.transform = `translate(${(h.x + this.left + Math.sin(t * 1.1) * 2 * idle).toFixed(1)}px,${(h.y + this.top + Math.cos(t * 0.9) * 2 * idle).toFixed(1)}px)`
    }
  }
  private mark(h: Hand, on: boolean): void {
    const g = this.grips.get(h.key)!
    g.style.setProperty('--c', h.color)
    g.classList.toggle('live', on)
  }
  /** Let go of everything and leave the screen. */
  rest(): void { for (const h of this.hands) { h.el.style.visibility = 'hidden'; if (h.phase !== 'rest') this.mark(h, false); h.phase = 'rest'; h.t = 0 } }
}
