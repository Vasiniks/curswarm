// Frames for the README preview, from the running site: node scripts/preview.mjs <outDir>
import { chromium } from '@playwright/test'
const out = process.argv[2]
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const film = async (name, sheet, from, to, n) => {
  const p = await b.newPage({ viewport: { width: 1200, height: 750 } })
  await p.goto(process.env.URL ?? 'http://127.0.0.1:5188/')
  await p.waitForTimeout(6500) // let the headline finish building
  for (let i = 0; i < n; i++) {
    await p.evaluate(async (screens) => {
      const { sheets, state } = window.__cave
      const y = Math.round(sheets[screens[0]].start + screens[1] * state().H)
      scrollTo(0, y)
      const until = performance.now() + 2500
      while (Math.abs(state().cur - y) > 1 && performance.now() < until) await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
    }, [sheet, from + ((to - from) * i) / (n - 1)])
    await p.screenshot({ path: `${out}/${name}-${String(i).padStart(3, '0')}.png` })
  }
  await p.close()
}
await Promise.all([film('a', 0, 0, 1.5, 46), film('b', 2, 0.15, 3.3, 46)])
await b.close()
