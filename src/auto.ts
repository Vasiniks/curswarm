import { curswarm, type Swarm } from './swarm.js'
import type { Options, Order } from './types.js'

export * from './index.js'

/** Every swarm started from HTML, by element. */
export const swarms = new Map<HTMLElement, Swarm>()

/**
 * No JavaScript needed: <main data-curswarm> builds itself when it scrolls into view.
 * data-curswarm="scrub" ties it to scrolling, data-curswarm="load" plays straight away.
 */
export function start(scope: ParentNode = document): void {
  for (const el of scope.querySelectorAll<HTMLElement>('[data-curswarm]')) {
    if (swarms.has(el)) continue
    const d = el.dataset
    const o: Options = {}
    if (d.cursors) o.cursors = Number(d.cursors) || 'auto'
    if (d.duration) o.duration = Number(d.duration) || 'auto'
    if (d.order) o.order = d.order as Order
    if (d.names !== undefined) o.names = d.names === 'false' ? false : d.names.split(',').map((n) => n.trim())
    if (d.colors) o.colors = d.colors.split(/[\s,]+/)
    const mode = d.curswarm
    if (mode !== 'scrub') o.autoplay = mode === 'load' ? true : 'visible'
    const swarm = curswarm(el, o)
    if (mode === 'scrub') swarm.scrub()
    swarms.set(el, swarm)
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => start(), { once: true })
  else start()
}
