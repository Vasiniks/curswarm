import { ARROW } from 'curswarm'

/** Where every cursor in the swarm should stand, and what colour it should be: x y z, then rgb. */
export interface Cloud { at: Float32Array; tint: Uint8Array; aspect: number }

/** Fill a shape with cursors. Whatever you draw is the shape; the colours come along. */
export function drawn(n: number, w: number, h: number, depth: number, draw: (c: CanvasRenderingContext2D) => void, keep?: (r: number, g: number, b: number) => boolean): Cloud {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const c = cv.getContext('2d', { willReadFrequently: true })!
  draw(c)
  const px = c.getImageData(0, 0, w, h).data
  const hit: number[] = []
  for (let i = 0; i < w * h; i++) if (px[i * 4 + 3] > 128 && (!keep || keep(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]))) hit.push(i)
  const at = new Float32Array(n * 3)
  const tint = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    const p = hit[Math.floor(Math.random() * hit.length)] ?? 0
    // Most stand on the front or the back, so the shape reads as solid when it turns.
    const z = Math.random() < 0.8 ? (Math.random() < 0.6 ? 0.5 : -0.5) : Math.random() - 0.5
    at.set([((p % w) + Math.random() - w / 2) / (h / 2), -(Math.floor(p / w) + Math.random() - h / 2) / (h / 2), z * depth], i * 3)
    tint.set([px[p * 4], px[p * 4 + 1], px[p * 4 + 2], 255], i * 4)
  }
  return { at, tint, aspect: w / h }
}

const blend = (c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops = ['#5a3bff', '#9333ff', '#ff3d9a', '#ff4d2e', '#ff9d2e']) => {
  const g = c.createLinearGradient(x0, y0, x1, y1)
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s))
  c.fillStyle = c.strokeStyle = g
}

export const arrow = (n: number) => drawn(n, 300, 400, 0.34, (c) => {
  c.translate(8, 8)
  c.scale(20.4, 20.4)
  blend(c, 1, 0, 9, 18, ['#0d6bff', '#5a3bff', '#9333ff', '#ff3d9a', '#ff4d2e', '#ff9d2e', '#ffd23d'])
  c.fill(new Path2D(ARROW))
})

const glyph = (n: number, draw: (c: CanvasRenderingContext2D) => void) => drawn(n, 400, 400, 0.3, (c) => {
  blend(c, 40, 0, 360, 400, ['#2c1170', '#5a3bff', '#0d6bff', '#9333ff'])
  c.lineWidth = 34
  c.lineJoin = c.lineCap = 'round'
  draw(c)
})
const box = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }

export const page = (n: number) => glyph(n, (c) => {
  c.strokeRect(80, 40, 240, 320)
  box(c, 120, 90, 160, 50, 6); box(c, 120, 180, 160, 22, 6); box(c, 120, 230, 160, 22, 6); box(c, 120, 280, 90, 22, 6)
})
export const controls = (n: number) => glyph(n, (c) => {
  c.beginPath(); c.moveTo(40, 60); c.lineTo(215, 200); c.lineTo(40, 340); c.closePath(); c.fill()
  box(c, 250, 55, 46, 290, 10); box(c, 325, 55, 46, 290, 10)
})
export const sliders = (n: number) => glyph(n, (c) => {
  for (const [y, x] of [[80, 270], [200, 120], [320, 220]]) { box(c, 20, y - 9, 360, 18, 9); c.beginPath(); c.arc(x, y, 44, 0, 7); c.fill() }
})
export const tag = (n: number) => glyph(n, (c) => {
  c.beginPath(); c.moveTo(120, 90); c.lineTo(35, 200); c.lineTo(120, 310); c.moveTo(280, 90); c.lineTo(365, 200); c.lineTo(280, 310); c.moveTo(235, 70); c.lineTo(165, 330); c.stroke()
})
export const heart = (n: number) => drawn(n, 400, 400, 0.45, (c) => {
  blend(c, 60, 40, 340, 360, ['#ff3d9a', '#ff4d2e', '#ff7f3a'])
  c.beginPath(); c.moveTo(200, 360); c.bezierCurveTo(-60, 180, 60, 10, 200, 110); c.bezierCurveTo(340, 10, 460, 180, 200, 360); c.fill()
})
export const word = (n: number, text: string) => drawn(n, 1500, 300, 0.12, (c) => {
  c.font = '900 260px Anybody'
  const w = c.measureText(text).width
  blend(c, 0, 0, 1500, 0, ['#5a3bff', '#0d6bff', '#9333ff', '#ff3d9a', '#ff4d2e'])
  c.setTransform(1480 / w, 0, 0, 1, 10, 0)
  c.textBaseline = 'middle'
  c.fillText(text, 0, 158)
})

/** A picture, without its paper. */
export async function plate(n: number, src: string, keep: (r: number, g: number, b: number) => boolean): Promise<Cloud> {
  const i = new Image()
  i.src = src
  await i.decode()
  return drawn(n, 340, 480, 0.3, (c) => { c.filter = 'saturate(1.7) contrast(1.1)'; c.drawImage(i, 0, 0, 340, 480) }, keep)
}

const PAL = [[13, 107, 255], [255, 77, 46], [255, 210, 61], [147, 51, 255], [255, 61, 154], [0, 180, 140]]
const free = (n: number, aspect: number, put: (i: number) => [number, number, number]): Cloud => {
  const at = new Float32Array(n * 3)
  const tint = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    at.set(put(i), i * 3)
    tint.set([...PAL[Math.floor(Math.random() * PAL.length)], 255], i * 4)
  }
  return { at, tint, aspect }
}
/** A knot in three dimensions, one colour running into the next along its length. */
export const knot = (n: number): Cloud => {
  const at = new Float32Array(n * 3), tint = new Uint8Array(n * 4)
  const path = (a: number) => { const r = 0.62 + 0.24 * Math.cos(3 * a); return [r * Math.cos(2 * a), r * Math.sin(2 * a), 0.34 * Math.sin(3 * a)] }
  const stops = [[13, 107, 255], [147, 51, 255], [255, 61, 154], [255, 77, 46], [255, 180, 30], [0, 175, 130]]
  for (let i = 0; i < n; i++) {
    const k = Math.random(), p = path(k * Math.PI * 2)
    const u = Math.random() * 2 - 1, a = Math.random() * 6.2832, r = Math.sqrt(1 - u * u) * 0.15
    at.set([p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r, p[2] + u * 0.15], i * 3)
    const s = k * stops.length, from = stops[Math.floor(s) % 6], to = stops[(Math.floor(s) + 1) % 6]
    tint.set([...from.map((v, j) => v + (to[j] - v) * (s % 1)), 255], i * 4)
  }
  return { at, tint, aspect: 1 }
}
export const globe = (n: number) => free(n, 1, () => {
  const y = 1 - 2 * Math.random(), r = Math.sqrt(1 - y * y), a = Math.random() * 6.2832
  return [Math.cos(a) * r, y, Math.sin(a) * r]
})
export const galaxy = (n: number) => free(n, 1, (i) => {
  const r = 0.12 + Math.random() ** 0.7, a = r * 5 + (i % 3) * 2.094 + (Math.random() - 0.5) * 0.9
  return [Math.cos(a) * r, (Math.random() - 0.5) * 0.14, Math.sin(a) * r]
})
