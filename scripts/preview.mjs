// Frames for the README preview, from the running site: node scripts/preview.mjs <outDir>
import { chromium } from '@playwright/test'
const out = process.argv[2]
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
/** Move from one place to another, a small step per picture. Places are [layer, screens]. */
const film = async (name, wait, from, to, n) => {
  const p = await b.newPage({ viewport: { width: 1200, height: 750 } })
  await p.goto(process.env.URL ?? 'http://127.0.0.1:5188/')
  await p.waitForFunction(() => window.__site)
  const go = (at) => p.evaluate(([l, y]) => { const s = window.__site; s.tour(false); scrollTo(0, s.sheets[l].start + y * s.state().H) }, at)
  await go(from)
  await p.waitForTimeout(wait)
  for (let i = 0; i < n; i++) {
    await go([from[0], from[1] + ((to - from[1]) * i) / (n - 1)])
    await p.screenshot({ path: `${out}/${name}-${String(i).padStart(3, '0')}.png` })
  }
  await p.close()
}
await Promise.all([film('0', 250, [0, 0], 0, 26), film('a', 6000, [0, 0.3], 2.6, 22), film('b', 5000, [1, 0.7], 2.2, 12), film('c', 7000, [3, 0.7], 2.85, 18)])
await b.close()
