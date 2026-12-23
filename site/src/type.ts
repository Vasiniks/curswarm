/** Letters that fill the room they get: the typeface has a width axis, so a word is stretched, never distorted. */
const STEPS: [number, string][] = [[50, 'ultra-condensed'], [62.5, 'extra-condensed'], [75, 'condensed'], [87.5, 'semi-condensed'], [100, 'normal'], [112.5, 'semi-expanded'], [125, 'expanded'], [150, 'extra-expanded']]
const ctx = document.createElement('canvas').getContext('2d')!
const known = new Map<string, number[]>()
let face = { cap: 0.7, top: 0.15 }
/** Call again when the fonts have arrived. */
export function learn(): void {
  known.clear()
  ctx.font = '900 100px Anybody'
  const m = ctx.measureText('H')
  const [cap, up, down] = [m.actualBoundingBoxAscent, m.fontBoundingBoxAscent, m.fontBoundingBoxDescent].map((v) => v / 100)
  face = { cap, top: (1 - up - down) / 2 + up - cap } // above the capitals, in a line of height 1
}
/** The stretch at which `text` is `em` wide, as near as the typeface can get, and how wide it is then. */
function stretch(text: string, em: number): [number, number] {
  let w = known.get(text)
  if (!w) known.set(text, (w = STEPS.map(([, key]) => { ctx.font = `900 ${key} 100px Anybody`; return ctx.measureText(text).width / 100 })))
  if (em <= w[0]) return [50, w[0]]
  for (let i = 1; i < w.length; i++) if (em <= w[i]) return [STEPS[i - 1][0] + (STEPS[i][0] - STEPS[i - 1][0]) * (em - w[i - 1]) / (w[i] - w[i - 1]), em]
  return [150, w[w.length - 1]]
}
/** Fill a box of w by h with one word. Returns the stretch it took. */
export function fill(el: HTMLElement, w: number, h: number, pad: number): number {
  const text = el.textContent!.toUpperCase()
  const room = Math.max(4, w - pad * 2)
  let size = Math.max(4, h - pad * 2) / face.cap
  const [s, em] = stretch(text, room / size)
  if (em * size > room) size = room / em
  el.style.cssText = `font-size:${size.toFixed(2)}px;font-stretch:${s.toFixed(1)}%;left:${((w - em * size) / 2).toFixed(1)}px;top:${((h - face.cap * size) / 2 - face.top * size).toFixed(1)}px`
  return s
}
/** Set every line of a heading to exactly the same width. */
export function block(el: HTMLElement): void {
  const w = el.clientWidth
  if (!w) return
  const size = parseFloat(getComputedStyle(el).fontSize)
  for (const line of el.children as Iterable<HTMLElement> & HTMLCollection) {
    const [s, em] = stretch(line.textContent!.toUpperCase(), w / size)
    line.style.cssText = `font-size:${(w / em * 0.998).toFixed(2)}px;font-stretch:${s.toFixed(1)}%`
  }
}
