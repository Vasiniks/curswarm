/** Eight triangles that keep making things, drawn the way a drawing tool shows a shape: edges, corners and guides. */
type Tri = [number, number, number, number, number, number]
const wheel: Tri[] = [0, 1, 2, 3].flatMap((k): Tri[] => {
  const r = (x: number, y: number): [number, number] => { for (let i = 0; i < k; i++) [x, y] = [-y, x]; return [x + 6, y + 6] }
  return [[...r(0, 0), ...r(0, -6), ...r(3, -3)], [...r(0, -6), ...r(3, -3), ...r(6, -6)]]
})
const FIGURES: Tri[][] = [
  // a cursor
  [[2, 0, 2, 5, 4.7, 7.6], [2, 5, 2, 10, 4.7, 7.6], [2, 0, 4.7, 7.6, 4.25, 3.45], [4.25, 3.45, 4.7, 7.6, 6.5, 6.9], [2, 0, 6.5, 6.9, 6, 3.4], [6, 3.4, 6.5, 6.9, 10.1, 6.8], [4.7, 7.6, 6.3, 11.4, 8.1, 10.6], [4.7, 7.6, 8.1, 10.6, 6.5, 6.9]],
  // a house
  [[0, 6, 6, 0, 6, 6], [1.5, 6, 1.5, 12, 5, 12], [1.5, 6, 5, 6, 5, 12], [5, 6, 5, 8, 7.5, 8], [6, 0, 12, 6, 6, 6], [5, 6, 7.5, 6, 7.5, 8], [7.5, 6, 7.5, 12, 10.5, 12], [7.5, 6, 10.5, 6, 10.5, 12]],
  // a boat
  [[5.5, 0, 5.5, 7.5, 0.5, 7.5], [0, 8.3, 2.5, 12, 2.5, 8.3], [2.5, 8.3, 2.5, 12, 6, 12], [2.5, 8.3, 6, 8.3, 6, 12], [6.3, 2, 6.3, 7.5, 10.5, 7.5], [6, 8.3, 9.5, 8.3, 9.5, 12], [6, 8.3, 6, 12, 9.5, 12], [9.5, 8.3, 12, 8.3, 9.5, 12]],
  // a bird
  [[4, 0, 8, 5.5, 4, 5.5], [1, 1.5, 4, 5.5, 4, 2.5], [2.5, 5.5, 9, 5.5, 5.5, 9.5], [0, 8.5, 2.5, 5.5, 3.4, 6.9], [8, 5.5, 10, 3, 10.4, 5.5], [10, 3.4, 12, 4.6, 10.3, 5], [9, 5.5, 7.9, 8.5, 5.5, 9.5], [5.5, 9.5, 6.5, 9.1, 6.2, 12]],
  // a tree
  [[6, 0, 3, 4, 6, 4], [6, 3, 2, 7.5, 6, 7.5], [6, 6, 1, 10.4, 6, 10.4], [5, 10.4, 5, 12, 7, 12], [6, 0, 9, 4, 6, 4], [6, 3, 10, 7.5, 6, 7.5], [6, 6, 11, 10.4, 6, 10.4], [5, 10.4, 7, 10.4, 7, 12]],
  wheel,
]
const HOLD = 3.4, MOVE = 2.8
const snap = (t: number) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2)

export class Tangram {
  private c: CanvasRenderingContext2D
  constructor(readonly canvas: HTMLCanvasElement, private colors: string[], private first = 0) { this.c = canvas.getContext('2d')! }
  draw(t: number, w = this.canvas.clientWidth, h = this.canvas.clientHeight): void {
    if (w < 8 || h < 8) return
    const { c, canvas } = this
    const k = Math.min(2, devicePixelRatio || 1)
    const [cw, ch] = [Math.round(w * k), Math.round(h * k)]
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch }
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, cw, ch)
    const s = Math.min(cw, ch) * 0.68 / 12
    c.setTransform(s, 0, 0, s, cw / 2 - s * 6, ch / 2 - s * 6)
    const turn = t / (HOLD + MOVE) + this.first, n = Math.floor(turn)
    const p = Math.max(0, (turn - n) * (HOLD + MOVE) - HOLD) / MOVE
    const from = FIGURES[n % FIGURES.length], to = FIGURES[(n + 1) % FIGURES.length]
    const [line, guide, ...fills] = this.colors, px = k / s, knob = Math.min(5, 1.5 + s / k * 0.35) * px
    const now = from.map((a, i) => {
      const b = to[i]
      const e = snap(Math.min(1, Math.max(0, p * 1.55 - i * 0.078)))
      const v = a.map((x, j) => x + (b[j] - x) * e)
      // Each piece turns half way round and back on its way.
      const mx = (v[0] + v[2] + v[4]) / 3, my = (v[1] + v[3] + v[5]) / 3
      const r = Math.sin(e * Math.PI) * 0.7 * (i % 2 ? 1 : -1)
      const [co, si] = [Math.cos(r), Math.sin(r)]
      return [0, 2, 4].map((j) => { const x = v[j] - mx, y = v[j + 1] - my; return [mx + x * co - y * si, my + x * si + y * co] })
    })
    // Guides: the longest edge of every piece, carried on past both ends.
    c.strokeStyle = guide
    c.lineWidth = px
    c.beginPath()
    for (const v of now) {
      const [a, b] = [[0, 1], [1, 2], [2, 0]].map(([i, j]) => [v[i], v[j]]).sort((m, n) => Math.hypot(n[0][0] - n[1][0], n[0][1] - n[1][1]) - Math.hypot(m[0][0] - m[1][0], m[0][1] - m[1][1]))[0]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (b[0] - a[0]) / l * 14, y = (b[1] - a[1]) / l * 14
      c.moveTo(a[0] - x, a[1] - y)
      c.lineTo(b[0] + x, b[1] + y)
    }
    c.stroke()
    const trace = (v: number[][]) => { c.beginPath(); v.forEach(([x, y], j) => c[j ? 'lineTo' : 'moveTo'](x, y)); c.closePath() }
    c.strokeStyle = line
    c.lineWidth = 1.5 * px
    c.lineJoin = 'round'
    now.forEach((v, i) => { trace(v); c.fillStyle = fills[i % fills.length]; c.fill(); c.stroke() })
    c.fillStyle = line
    for (const v of now) for (const [x, y] of v) c.fillRect(x - knob / 2, y - knob / 2, knob, knob)
  }
}
