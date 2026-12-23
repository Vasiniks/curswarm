/** Two rulers along the page, as in any drawing tool. The one on the left moves with the scroll. */
const SIZE = 20
export class Rulers {
  private ctx: CanvasRenderingContext2D[]
  private last = ''
  constructor(private x: HTMLCanvasElement, private y: HTMLCanvasElement) { this.ctx = [x, y].map((c) => c.getContext('2d')!) }
  /** `at` is the point to mark, `color` whose it is, and `scroll` how far down the page we are. */
  draw(scroll: number, at: [number, number] | undefined, color: string): void {
    const w = this.x.clientWidth, h = this.y.clientHeight
    if (!w || !h) return
    const k = Math.min(2, devicePixelRatio || 1)
    const key = [w, h, k, Math.round(scroll), at?.map(Math.round), color].join()
    if (key === this.last) return
    this.last = key
    const top = this.y.getBoundingClientRect().top
    ;[this.x, this.y].forEach((cv, i) => {
      const c = this.ctx[i], long = i ? h : w
      const [cw, ch] = i ? [SIZE * k, h * k] : [w * k, SIZE * k]
      if (cv.width !== Math.round(cw) || cv.height !== Math.round(ch)) { cv.width = Math.round(cw); cv.height = Math.round(ch) }
      // Draw both lying down; the left one is turned a quarter.
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.clearRect(0, 0, cv.width, cv.height)
      if (i) c.setTransform(0, k, k, 0, 0, 0); else c.setTransform(k, 0, 0, k, 0, 0)
      const from = i ? scroll : -SIZE
      c.fillStyle = '#151a2466'
      for (let v = Math.ceil(from / 10) * 10; v < from + long; v += 10) c.fillRect(Math.round(v - from), SIZE, 1, v % 100 ? (v % 50 ? -4 : -7) : -SIZE)
      if (at) {
        const m = at[i] - (i ? top : 0)
        c.fillStyle = color
        c.beginPath(); c.moveTo(m, SIZE); c.lineTo(m - 5, SIZE - 9); c.lineTo(m + 5, SIZE - 9); c.fill()
      }
      c.font = '500 9px "Martian Mono", monospace'
      c.fillStyle = '#151a24a8'
      for (let v = Math.ceil(from / 100) * 100 - 100; v < from + long; v += 100) {
        const p = v - from + 4
        if (v < 0) continue
        if (i) { c.save(); c.setTransform(0, -k, k, 0, 0, 0); c.textAlign = 'right'; c.fillText(String(v), -p, 9); c.restore() }
        else c.fillText(String(v), p, 9)
      }
    })
  }
}
