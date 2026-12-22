// Screenshots of the running site: node scripts/shoot.mjs <outDir> [width] [height] [group,group]
import { chromium } from '@playwright/test'
const [out, w = 1440, h = 900, group = 'all'] = process.argv.slice(2)
const url = process.env.URL ?? 'http://127.0.0.1:5188/'
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const said = new Set()
const open = async () => {
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1, hasTouch: +w < 700, isMobile: +w < 700 })
  const say = (s) => { if (!said.has(s)) { said.add(s); console.log(s) } }
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && say(`${m.type()} ${m.text()}`))
  page.on('pageerror', (e) => say(`pageerror ${e.message}`))
  await page.goto(url)
  await page.waitForFunction(() => !document.documentElement.classList.contains('waiting'))
  await page.evaluate(() => window.__site?.tour(false))
  return page
}
/** Move there the way a visitor would, over `ms`, so the swarm has time to follow. */
const at = async (page, sheet, share, name, ms = 1200, after = 500) => {
  await page.evaluate(async ([i, s, ms]) => {
    const c = window.__site
    if (!c) return
    const { H } = c.state(), a = c.sheets[i], to = a.start + (s <= 0 ? -s * H : (a.dwell + a.fall * s) * H), from = scrollY, t0 = performance.now()
    await new Promise((done) => { const f = () => { const k = Math.min(1, (performance.now() - t0) / ms); scrollTo(0, from + (to - from) * k); k < 1 ? requestAnimationFrame(f) : done() }; f() })
  }, [sheet, share, ms])
  await page.waitForTimeout(after)
  await page.screenshot({ path: `${out}/${name}.png` })
}
const jobs = {
  intro: async (p) => { for (const [i, t] of [[0, 500], [1, 1200], [2, 4500], [3, 6500], [4, 7000]]) { await p.waitForTimeout(t); await p.screenshot({ path: `${out}/intro-${i}.png` }) } },
  cave: async (p) => { await p.waitForTimeout(5000); for (const c of [0.12, 0.28, 0.46, 0.64, 0.8, 0.93]) await at(p, 0, c, `cave-${Math.round(c * 100)}`, 700, 250) },
  drag: async (p) => { await p.waitForTimeout(1500); await at(p, 1, 0, 'moves', 900, 4500); for (const c of [0.25, 0.5, 0.75]) await at(p, 1, c, `drag-${c * 100}`, 700, 250) },
  cloth: async (p) => { await p.waitForTimeout(1500); await at(p, 2, -1.5, 'scroll', 900, 2500); await at(p, 2, -3.3, 'scroll-end', 700, 700); for (const c of [0.25, 0.5, 0.75]) await at(p, 2, c, `cloth-${c * 100}`, 700, 250) },
  fly: async (p) => { await p.waitForTimeout(1500); await at(p, 3, 0, 'play', 900, 5500); for (const c of [0.2, 0.5, 0.8]) await at(p, 3, c, `fly-${c * 100}`, 900, 500) },
  docs: async (p) => { await p.waitForTimeout(1500); await at(p, 4, 0, 'docs-0', 900, 4500); for (const [i, y] of [1.1, 2, 3.2, 20].entries()) await at(p, 4, -y, `docs-${i + 1}`, 900, 2800) },
}
await Promise.all(Object.entries(jobs).filter(([k]) => group === 'all' || group.split(',').includes(k)).map(async ([k, run]) => {
  const p = await open()
  if (k === 'intro' || group !== 'all') console.log(k, JSON.stringify(await p.evaluate(() => ({ state: window.__site?.state(), over: [...document.querySelectorAll('.sheet')].map((s) => s.scrollHeight - s.clientHeight) }))))
  await run(p)
  await p.close()
}))
await browser.close()
