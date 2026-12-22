// Frame times from the top to the footer: node scripts/perf.mjs [cpuSlowdown] [w] [h] [seconds]
import { chromium } from '@playwright/test'
const [slow = 1, w = 1440, h = 900, secs = 22] = process.argv.slice(2).map(Number)
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })
await p.goto(process.env.URL ?? 'http://127.0.0.1:5188/')
if (slow > 1) await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: slow })
await p.waitForFunction(() => window.__site)
await p.evaluate(() => __site.tour(false))
await p.waitForTimeout(7000) // the intro, then the shapes and pictures
const r = await p.evaluate(async (ms) => {
  const { state, stale, later, lenis, sheets } = __site
  const waiting = [stale.size, later.length]
  const t = [], slowAt = []; let last = performance.now(); const start = last
  await new Promise((done) => requestAnimationFrame(function f(n) {
    const d = n - last; last = n; t.push(d)
    const s = state(); if (d > 25) slowAt.push([s.going >= 0 ? `fall${s.going}` : `rest${s.at}`, Math.round(d)])
    const k = (n - start) / ms; scrollTo(0, k * lenis.limit); k < 1 ? requestAnimationFrame(f) : done()
  }))
  t.sort((a, b) => a - b)
  const at = (q) => +t[Math.min(t.length - 1, Math.floor(t.length * q))].toFixed(1)
  return { waiting, frames: t.length, median: at(.5), p95: at(.95), p99: at(.99), worst: at(1), over25ms: slowAt.length, steps: state().steps, slowAt: slowAt.map((x) => x.join(' ')).join(', ') }
}, secs * 1000)
console.log(`${w}x${h} cpu/${slow}`, JSON.stringify(r)); await b.close()
