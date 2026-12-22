// Frame times while scrolling through every fall: node scripts/perf.mjs [cpuSlowdown] [w] [h]
import { chromium } from '@playwright/test'
const [slow = 1, w = 1440, h = 900] = process.argv.slice(2).map(Number)
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })
await p.goto(process.env.URL ?? 'http://127.0.0.1:5188/')
if (slow > 1) await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: slow })
await p.waitForTimeout(7500) // the intro, then the pictures
const r = await p.evaluate(async () => {
  const gl = document.createElement('canvas').getContext('webgl2'); const d = gl.getExtension('WEBGL_debug_renderer_info')
  const { end } = window.__cave.state()
  const long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => long.push(Math.round(e.duration)))).observe({ entryTypes: ['longtask'] })
  const t = [], slowAt = []; let last = performance.now(); const start = last; const ms = 9000
  await new Promise((done) => requestAnimationFrame(function f(n) { t.push(n - last); if (n - last > 25) slowAt.push([Math.round(scrollY), Math.round(n - last)]); last = n; const k = (n - start) / ms; scrollTo(0, k * (end + 1200)); k < 1 ? requestAnimationFrame(f) : done() }))
  t.sort((a, b) => a - b)
  return { gpu: d && gl.getParameter(d.UNMASKED_RENDERER_WEBGL), frames: t.length, median: t[t.length >> 1].toFixed(1), p95: t[Math.floor(t.length * .95)].toFixed(1), p99: t[Math.floor(t.length * .99)].toFixed(1), worst: t.at(-1).toFixed(1), slowAt: slowAt, over25ms: t.filter((x) => x > 25).length, long }
})
console.log(`cpu/${slow}`, JSON.stringify(r)); await b.close()
