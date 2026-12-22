import type { Point } from './types.js'

/** The pointer, 18 units tall, with its tip at 0,0. */
export const ARROW = 'M0 0 L0 16.4 L4.4 12.5 L7.1 18.7 L10 17.4 L7.3 11.4 L13.2 11.1 Z'
let arrow: Path2D | undefined

const UI = '600 11px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif'

/** Pick black or white text, whichever reads better on `color`. */
export function readable(color: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(color)
  if (!m) return '#fff'
  const n = parseInt(m[1], 16)
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const l = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
  return l > 0.3 ? '#14102b' : '#fff'
}

const widths = new Map<string, number>()
function widthOf(ctx: CanvasRenderingContext2D, text: string): number {
  let w = widths.get(text)
  if (w === undefined) {
    if (widths.size > 600) widths.clear()
    widths.set(text, (w = ctx.measureText(text).width))
  }
  return w
}

export function drawTag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, align = 0): void {
  ctx.font = UI
  const w = widthOf(ctx, text) + 12
  const left = Math.round(x - w * align)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(left, y, w, 18, 4)
  ctx.fill()
  ctx.fillStyle = readable(color)
  ctx.textBaseline = 'middle'
  ctx.fillText(text, left + 6, y + 9.5)
}

export function drawCursor(ctx: CanvasRenderingContext2D, at: Point, color: string, name: string, scale = 1, press = 0, lean = 0): void {
  arrow ??= new Path2D(ARROW)
  ctx.save()
  ctx.translate(at.x, at.y)
  ctx.scale(scale, scale)
  if (name) drawTag(ctx, name, 12, 17, color)
  const s = 1.15 - press * 0.18
  ctx.scale(s, s)
  ctx.rotate(lean)
  ctx.lineJoin = 'round'
  ctx.lineWidth = 2.6
  ctx.strokeStyle = '#fff'
  ctx.stroke(arrow)
  ctx.fillStyle = color
  ctx.fill(arrow)
  ctx.restore()
}

/** A small cursor that points where it is going. */
export function drawMinnow(ctx: CanvasRenderingContext2D, at: Point, heading: number, color: string, scale: number): void {
  arrow ??= new Path2D(ARROW)
  ctx.save()
  ctx.translate(at.x, at.y)
  ctx.rotate(heading + 2.0) // the arrow is drawn pointing up and to the left
  ctx.scale(scale, scale)
  ctx.fillStyle = color
  ctx.fill(arrow)
  ctx.restore()
}

export function drawIBeam(ctx: CanvasRenderingContext2D, at: Point, color: string, name: string, scale = 1): void {
  if (name) drawTag(ctx, name, at.x + 8 * scale, at.y + 8 * scale, color)
}

export function drawSelection(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, handles: boolean): void {
  ctx.strokeStyle = color
  ctx.lineWidth = 1.5
  ctx.strokeRect(x, y, w, h)
  if (!handles || w < 14 || h < 14) return
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) ctx.rect(cx - 3, cy - 3, 6, 6)
  ctx.fill()
  ctx.stroke()
}

export function drawRipple(ctx: CanvasRenderingContext2D, at: Point, k: number, color: string): void {
  ctx.globalAlpha = 1 - k
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(at.x, at.y, 4 + k * 18, 0, Math.PI * 2)
  ctx.stroke()
  ctx.globalAlpha = 1
}
