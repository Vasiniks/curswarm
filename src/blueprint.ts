import type { Job, Point } from './types.js'

export const ATTR = 'data-curswarm-job'

/** A job plus the live DOM it controls. */
export interface LiveJob extends Job {
  el: HTMLElement | SVGElement
  nodes: Text[]
  /** The element already uses clip-path, so it appears instead of being wiped in. */
  clipped: boolean
}

export interface Blueprint { jobs: LiveJob[]; width: number; height: number }

const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'LINK', 'META', 'BR', 'WBR', 'SOURCE', 'TRACK', 'AUDIO'])
const MEDIA = new Set(['IMG', 'SVG', 'VIDEO', 'CANVAS', 'IFRAME', 'OBJECT', 'EMBED', 'INPUT', 'TEXTAREA', 'SELECT', 'METER', 'PROGRESS', 'MATH'])

const clear = (c: string) => c === 'transparent' || /,\s*0\)$/.test(c) || /\/\s*0\)$/.test(c)
const num = (v: string) => parseFloat(v) || 0

function paints(cs: CSSStyleDeclaration): boolean {
  return (
    !clear(cs.backgroundColor) ||
    cs.backgroundImage !== 'none' ||
    cs.boxShadow !== 'none' ||
    (num(cs.borderTopWidth) > 0 && !clear(cs.borderTopColor)) ||
    (num(cs.borderRightWidth) > 0 && !clear(cs.borderRightColor)) ||
    (num(cs.borderBottomWidth) > 0 && !clear(cs.borderBottomColor)) ||
    (num(cs.borderLeftWidth) > 0 && !clear(cs.borderLeftColor))
  )
}

const hasPseudo = (el: Element) =>
  ['::before', '::after'].some((p) => {
    const c = getComputedStyle(el, p).content
    return c !== 'none' && c !== 'normal' && c !== ''
  })

/** Read the target and list everything on it that can be drawn, typed, placed or copied. */
export function blueprint(root: HTMLElement, opts: { copies?: boolean } = {}): Blueprint {
  const origin = root.getBoundingClientRect()
  const jobs: LiveJob[] = []
  const typed = new Set<Element>()
  const ox = origin.left
  const oy = origin.top

  const add = (kind: Job['kind'], el: LiveJob['el'], r: DOMRect, deps: number[], cs?: CSSStyleDeclaration): LiveJob => {
    const job: LiveJob = {
      id: jobs.length, kind, el, deps, nodes: [], chars: 0, size: 0,
      x: r.left - ox, y: r.top - oy, w: r.width, h: r.height,
      clipped: !!cs && cs.clipPath !== 'none',
    }
    jobs.push(job)
    return job
  }

  /** Text that flows in this element, including plain inline children such as <b> and <a>. */
  const collect = (el: Element, out: Text[]) => {
    for (const n of el.childNodes) {
      if (n.nodeType === 3) {
        if (n.nodeValue!.trim()) out.push(n as Text)
      } else if (n.nodeType === 1) {
        const c = n as HTMLElement
        if (SKIP.has(c.tagName) || MEDIA.has(c.tagName.toUpperCase()) || c.hasAttribute('data-curswarm-ignore')) continue
        const cs = getComputedStyle(c)
        if (cs.display === 'inline' && cs.visibility !== 'hidden' && !paints(cs) && !hasPseudo(c)) {
          typed.add(c)
          collect(c, out)
        }
      }
    }
  }

  const walk = (el: HTMLElement, deps: number[]) => {
    const tag = el.tagName.toUpperCase()
    if (SKIP.has(tag) || el.hasAttribute('data-curswarm-ignore')) return
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.opacity === '0') return
    const r = el.getBoundingClientRect()
    const visible = cs.visibility !== 'hidden' && r.width >= 1 && r.height >= 1

    if (MEDIA.has(tag) || el.hasAttribute('data-curswarm-whole')) {
      if (visible) add('media', el, r, deps, cs)
      return
    }

    if (visible && cs.display !== 'contents' && !typed.has(el)) {
      const marker = cs.display === 'list-item' && cs.listStyleType !== 'none'
      if (paints(cs) || marker || hasPseudo(el)) deps = [add('box', el, r, deps, cs).id]
    }

    if (cs.visibility !== 'hidden' && !typed.has(el)) {
      const nodes: Text[] = []
      collect(el, nodes)
      if (nodes.length) addText(el, nodes, cs, deps)
    }

    children(el, deps)
  }

  const addText = (el: HTMLElement, nodes: Text[], cs: CSSStyleDeclaration, deps: number[]) => {
    const range = document.createRange()
    let l = Infinity, t = Infinity, right = -Infinity, b = -Infinity
    let last: DOMRect | undefined
    for (const n of nodes) {
      range.selectNodeContents(n)
      for (const r of range.getClientRects()) {
        if (r.width < 0.5) continue
        l = Math.min(l, r.left); t = Math.min(t, r.top)
        right = Math.max(right, r.right); b = Math.max(b, r.bottom)
        last = r
      }
    }
    if (!last) return
    const job = add('text', el, new DOMRect(l, t, right - l, b - t), deps)
    job.nodes = nodes
    job.chars = nodes.reduce((s, n) => s + n.length, 0)
    job.size = num(cs.fontSize)
    job.textEnd = { x: last.right - ox, y: last.top + last.height / 2 - oy }
  }

  const children = (el: HTMLElement, deps: number[]) => {
    const kids = [...el.children] as HTMLElement[]
    // Three or more matching siblings: build the first, option-drag the rest.
    const groups = new Map<string, HTMLElement[]>()
    if (opts.copies !== false && kids.length > 2) {
      for (const k of kids) {
        const r = k.getBoundingClientRect()
        if (r.width < 6 || r.height < 6 || typed.has(k)) continue
        const key = `${k.tagName}|${k.childElementCount}|${Math.round(r.width / 4)}|${Math.round(r.height / 4)}`
        const g = groups.get(key)
        if (g) g.push(k)
        else groups.set(key, [k])
      }
    }
    const master = new Map<HTMLElement, HTMLElement>()
    for (const g of groups.values()) if (g.length > 2) for (const k of g.slice(1)) master.set(k, g[0])

    const built = new Map<HTMLElement, number[]>()
    for (const k of kids) {
      const m = master.get(k)
      const ids = m && built.get(m)
      if (m && ids?.length && !k.hasAttribute('data-curswarm-ignore')) {
        const cs = getComputedStyle(k)
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue
        const mr = m.getBoundingClientRect()
        add('copy', k, k.getBoundingClientRect(), ids).master = { x: mr.left - ox, y: mr.top - oy, w: mr.width, h: mr.height }
      } else {
        const before = jobs.length
        walk(k, deps)
        built.set(k, Array.from({ length: jobs.length - before }, (_, i) => before + i))
      }
    }
  }

  children(root, [])
  // Text sitting directly in the target.
  const own: Text[] = []
  collect(root, own)
  const free = own.filter((n) => !jobs.some((j) => j.nodes.includes(n)))
  if (free.length) addText(root, free, getComputedStyle(root), [])

  return { jobs, width: origin.width, height: origin.height }
}

/** Position of the caret after each character, measured once from the real layout. */
export function caretPath(job: LiveJob, origin: Point): { x: Float32Array; y: Float32Array; h: Float32Array } {
  const n = job.chars + 1
  const x = new Float32Array(n), y = new Float32Array(n), h = new Float32Array(n)
  const range = document.createRange()
  let i = 0
  for (const node of job.nodes) {
    // Exact for short text, sampled for long paragraphs.
    const step = node.length > 160 ? 4 : 1
    for (let k = 0; k < node.length; k += step) {
      range.setStart(node, k)
      range.setEnd(node, Math.min(node.length, k + step))
      const rects = range.getClientRects()
      const r = rects[rects.length - 1]
      for (let s = 0; s < step && k + s < node.length; s++) {
        i++
        if (r && r.height) { x[i] = r.right - origin.x; y[i] = r.top - origin.y; h[i] = r.height }
        else { x[i] = x[i - 1]; y[i] = y[i - 1]; h[i] = h[i - 1] }
      }
    }
  }
  x[0] = job.x; y[0] = y[1] ?? job.y; h[0] = h[1] ?? job.h
  return { x, y, h }
}
