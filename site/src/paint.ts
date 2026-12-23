/**
 * Paints a section of this page into a canvas, reading positions from the real layout. It only
 * knows what this site uses: boxes, borders, rounded corners, images, inline SVG and text.
 */
const svgs = new Map<string, HTMLImageElement>()
const STRETCH: Record<string, string> = {
  '50%': 'ultra-condensed', '62.5%': 'extra-condensed', '75%': 'condensed', '87.5%': 'semi-condensed',
  '100%': 'normal', '112.5%': 'semi-expanded', '125%': 'expanded', '150%': 'extra-expanded',
}

const markup = (el: SVGElement, w: number, h: number) => {
  const c = el.cloneNode(true) as SVGElement
  c.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  c.setAttribute('width', String(w))
  c.setAttribute('height', String(h))
  c.removeAttribute('class')
  c.style.color = getComputedStyle(el).color
  return c.outerHTML
}

/** Inline SVG has to be decoded before it can be painted. */
export async function prepare(root: HTMLElement): Promise<void> {
  await Promise.all([...root.querySelectorAll('svg')].map(async (el) => {
    const r = el.getBoundingClientRect()
    if (!r.width) return
    const src = markup(el, r.width, r.height)
    if (svgs.has(src)) return
    const img = new Image()
    img.src = `data:image/svg+xml,${encodeURIComponent(src)}`
    svgs.set(src, img)
    await img.decode().catch(() => {})
  }))
  await Promise.all([...root.querySelectorAll('img')].map((i) => i.decode().catch(() => {})))
}

export function paint(root: HTMLElement, ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number): void {
  const o = root.getBoundingClientRect()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.globalAlpha = 1
  ctx.clearRect(0, 0, w, h) // the ground stays clear: the moving colour shows through

  // Letters a swarm has not typed yet stay invisible here too.
  const untyped = new Map<Node, number>()
  const hl = 'highlights' in CSS ? CSS.highlights.get('curswarm') : undefined
  hl?.forEach((r) => { if (r.endOffset > r.startOffset) untyped.set(r.startContainer, r.startOffset) })

  const visit = (el: Element, alpha: number) => {
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || el.tagName === 'CANVAS' && !el.hasAttribute('data-paint')) return
    alpha *= parseFloat(cs.opacity)
    if (!alpha) return
    const r = el.getBoundingClientRect()
    const x = r.left - o.left
    const y = r.top - o.top
    const shown = cs.visibility !== 'hidden'
    ctx.globalAlpha = alpha
    const radius = Math.min(parseFloat(cs.borderTopLeftRadius) * (cs.borderTopLeftRadius.endsWith('%') ? r.width / 100 : 1) || 0, r.width / 2, r.height / 2)

    if (shown && r.width && r.height) {
      if (el instanceof SVGElement) {
        const img = svgs.get(markup(el, r.width, r.height))
        if (img?.complete && img.naturalWidth) ctx.drawImage(img, x, y, r.width, r.height)
        return
      }
      if (el instanceof HTMLCanvasElement) { ctx.drawImage(el, x, y, r.width, r.height); return }
      const bw = parseFloat(cs.borderTopWidth)
      const bb = parseFloat(cs.borderBottomWidth)
      const fill = cs.backgroundColor
      // Only hard, offset shadows are used here: rgba(…) x y 0 0.
      const hard = /^(rgba?\([^)]+\)) (-?[\d.]+)px (-?[\d.]+)px 0px 0px$/.exec(cs.boxShadow)
      if (hard) {
        ctx.save()
        // Shadows are not drawn under the element itself.
        const outside = new Path2D()
        outside.rect(0, 0, w, h)
        outside.roundRect(x, y, r.width, r.height, radius)
        ctx.clip(outside, 'evenodd')
        ctx.fillStyle = hard[1]
        ctx.beginPath()
        ctx.roundRect(x + +hard[2], y + +hard[3], r.width, r.height, radius)
        ctx.fill()
        ctx.restore()
      }
      if (fill !== 'rgba(0, 0, 0, 0)') {
        ctx.fillStyle = fill
        ctx.beginPath()
        ctx.roundRect(x, y, r.width, r.height, radius)
        ctx.fill()
      }
      // The one gradient that is painted: a box cut from corner to corner.
      const cut = /^linear-gradient\(to (?:right top|top right), (rgba?\([^)]+\)) 50%/.exec(cs.backgroundImage)
      if (cut) {
        const [l, t] = [x + parseFloat(cs.borderLeftWidth), y + bw], [w, d] = [r.width - 2 * (l - x), r.height - bw - bb]
        ctx.fillStyle = cut[1]
        ctx.beginPath()
        ctx.moveTo(l, t); ctx.lineTo(l + w, t + d); ctx.lineTo(l, t + d)
        ctx.fill()
      }
      const side = [bw, parseFloat(cs.borderRightWidth), bb, parseFloat(cs.borderLeftWidth)]
      if (side.some((v) => v !== bw)) {
        const tint = [cs.borderTopColor, cs.borderRightColor, cs.borderBottomColor, cs.borderLeftColor]
        const at = [[x, y, r.width, bw], [x + r.width - side[1], y, side[1], r.height], [x, y + r.height - bb, r.width, bb], [x, y, side[3], r.height]]
        at.forEach(([a, b, c, d], i) => { if (side[i]) { ctx.fillStyle = tint[i]; ctx.fillRect(a, b, c, d) } })
      } else if (bw && cs.borderTopStyle !== 'none') {
        ctx.strokeStyle = cs.borderTopColor
        ctx.lineWidth = bw
        ctx.beginPath()
        ctx.roundRect(x + bw / 2, y + bw / 2, r.width - bw, r.height - bw, Math.max(0, radius - bw / 2))
        ctx.stroke()
      }
      if (el instanceof HTMLImageElement) {
        if (el.complete && el.naturalWidth) {
          const k = Math.max(r.width / el.naturalWidth, r.height / el.naturalHeight)
          const sw = r.width / k, sh = r.height / k
          const py = parseFloat(cs.objectPosition.split(' ')[1]) / 100
          ctx.save()
          ctx.beginPath()
          ctx.roundRect(x, y, r.width, r.height, radius)
          ctx.clip()
          ctx.drawImage(el, (el.naturalWidth - sw) / 2, (el.naturalHeight - sh) * (Number.isFinite(py) ? py : 0.5), sw, sh, x, y, r.width, r.height)
          ctx.restore()
        }
        return
      }
      if (el instanceof HTMLInputElement) {
        setFont(ctx, cs)
        ctx.fillStyle = cs.color
        ctx.textBaseline = 'middle'
        ctx.fillText(el.value, x + bw + parseFloat(cs.paddingLeft), y + r.height / 2 + 1)
        return
      }
    }
    const clip = cs.overflow !== 'visible' && el !== root
    if (clip) {
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(x, y, r.width, r.height, radius)
      ctx.clip()
    }
    for (const n of el.childNodes) {
      if (n.nodeType === 1) visit(n as Element, alpha)
      else if (n.nodeType === 3 && shown && n.nodeValue!.trim()) { ctx.globalAlpha = alpha; text(n as Text, cs) }
    }
    if (clip) ctx.restore()
  }

  const range = document.createRange()
  const text = (n: Text, cs: CSSStyleDeclaration) => {
    const s = cs.textTransform === 'uppercase' ? n.nodeValue!.toUpperCase() : n.nodeValue!
    const end = untyped.get(n) ?? s.length
    if (!end) return
    setFont(ctx, cs)
    ctx.fillStyle = cs.color
    ctx.textBaseline = 'alphabetic'
    const up = ctx.measureText('x').fontBoundingBoxAscent
    // A canvas only knows the named widths, and spaces letters a little differently. Make up the rest.
    let line = '', lx = 0, ly = 0, end_ = 0
    const flush = () => {
      const k = line.trim() ? (end_ - lx) / ctx.measureText(line.trimEnd()).width : 1
      if (Math.abs(k - 1) > 0.001) {
        ctx.save()
        ctx.translate(lx, ly + up)
        ctx.scale(k, 1)
        ctx.fillText(line, 0, 0)
        ctx.restore()
      } else if (line.trim()) ctx.fillText(line, lx, ly + up)
      line = ''
    }
    for (let i = 0; i < end; i++) {
      range.setStart(n, i)
      range.setEnd(n, i + 1)
      const r = range.getClientRects()[0]
      if (!r || !r.width) continue
      const top = r.top - o.top
      if (!line || Math.abs(top - ly) > 2) { flush(); lx = r.left - o.left; ly = top }
      if (/\S/.test(s[i])) end_ = r.right - o.left
      line += /\s/.test(s[i]) ? ' ' : s[i]
    }
    flush()
  }

  for (const c of root.children) visit(c, 1)
}

/*
 * A canvas can only ask for the nine named widths, which is too coarse for letters this large. A
 * font face that offers a single width always answers with that one, so these fill the gaps.
 */
const STEP = 3.125
const between = new Map<number, string>()
export async function widths(): Promise<void> {
  await Promise.all(Array.from({ length: 33 }, (_, i) => 50 + i * STEP).map(async (w) => {
    if (`${w}%` in STRETCH) return
    const name = `Anybody-${w * 1000}`
    const face = new FontFace(name, 'url(./fonts/anybody.woff2)', { weight: '100 900', stretch: `${w}%` })
    try { document.fonts.add(await face.load()); between.set(w, name) } catch { /* the nearest named width will do */ }
  }))
}
const nearest = (v: number) => Object.entries(STRETCH).reduce((a, b) => (Math.abs(parseFloat(b[0]) - v) < Math.abs(parseFloat(a[0]) - v) ? b : a))[1]
function setFont(ctx: CanvasRenderingContext2D, cs: CSSStyleDeclaration): void {
  const own = /^"?Anybody/.test(cs.fontFamily) ? between.get(Math.round(parseFloat(cs.fontStretch) / STEP) * STEP) : undefined
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${STRETCH[cs.fontStretch] ?? (own ? 'normal' : nearest(parseFloat(cs.fontStretch)))} ${cs.fontSize} ${own ? `"${own}"` : cs.fontFamily}`
  if ('letterSpacing' in ctx) ctx.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing
}
