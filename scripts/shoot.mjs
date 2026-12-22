// Screenshots of the running site: node scripts/shoot.mjs <outDir> [width] [height] [group]
import { chromium } from '@playwright/test'
const [out, w = 1440, h = 900, group = 'all'] = process.argv.slice(2)
const url = process.env.URL ?? 'http://127.0.0.1:5188/'
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const open = async () => {
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1, hasTouch: +w < 700, isMobile: +w < 700 })
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.type(), m.text()))
  page.on('pageerror', (e) => console.log('pageerror', e.message))
  await page.goto(url)
  await page.waitForFunction(() => !document.documentElement.classList.contains('waiting'))
  return page
}
const at = async (page, sheet, screens, name) => {
  await page.evaluate(([i, s]) => { const c = window.__cave; if (!c) return; const { H } = c.state(); scrollTo(0, c.sheets[i].start + s * H) }, [sheet, screens])
  await page.waitForTimeout(name.startsWith('fall') ? 900 : 1300)
  await page.screenshot({ path: `${out}/${name}.png` })
}
const jobs = {
  intro: async (p) => { for (const t of [300, 900, 1500, 3400]) { await p.waitForTimeout(t === 300 ? 300 : t === 3400 ? 3200 : 600); await p.screenshot({ path: `${out}/intro-${t}.png` }) } },
  fall0: async (p) => { await p.waitForTimeout(5500); for (const c of [0.12, 0.3, 0.5, 0.7, 0.9]) await at(p, 0, 0.2 + 1.35 * c, `fall0-${c * 100}`) },
  sheets: async (p) => { await at(p, 1, 0.3, 'moves'); await at(p, 2, 1.2, 'scroll-a'); await at(p, 2, 3.2, 'scroll-b'); await at(p, 3, 0.3, 'play') },
  falls: async (p) => { await at(p, 1, 0.7 + 0.6, 'fall1'); await at(p, 2, 3.4 + 0.6, 'fall2'); await at(p, 3, 0.7 + 0.6, 'fall3') },
  docs: async (p) => { await at(p, 4, 0, 'docs-0'); await at(p, 4, 0.8, 'docs-1'); await at(p, 4, 1.7, 'docs-2'); await at(p, 4, 9, 'docs-end') },
}
await Promise.all(Object.entries(jobs).filter(([k]) => group === 'all' || group.split(',').includes(k)).map(async ([k, run]) => {
  const p = await open()
  if (k === 'intro') console.log('state', JSON.stringify(await p.evaluate(() => ({ cave: !!window.__cave, over: [...document.querySelectorAll('.sheet')].map((s) => [s.id, s.scrollHeight, s.clientHeight]) }))))
  await run(p)
  await p.close()
}))
await browser.close()
