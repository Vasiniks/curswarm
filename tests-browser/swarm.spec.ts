import { expect, test, type Page } from '@playwright/test'
import { differing } from './pixels'

const open = async (page: Page) => {
  await page.goto('http://127.0.0.1:5199/')
  await page.waitForFunction(() => 'lib' in window)
}
/** Runs in the page: `s` is a swarm on #site. */
const make = (page: Page, opts: object = {}) =>
  page.evaluate((o) => { const w = window as any; w.s = w.lib.curswarm('#site', o) }, opts)
const html = (page: Page) => page.evaluate(() => document.querySelector('#site')!.outerHTML)

test('the page is untouched after building, to the byte and to the pixel', async ({ page }) => {
  await open(page)
  const shot = await page.screenshot() // first: Playwright itself touches inputs to hide the caret
  const before = await html(page)
  await make(page, { duration: 0.6 })
  await page.evaluate(() => (window as any).s.play())
  expect(await html(page)).toBe(before)
  // Chrome dithers gradients one level differently where it repainted, and may re-antialias a corner.
  const left = await differing(page, shot, await page.screenshot(), 2)
  expect(left === 'identical' || parseInt(left) < 12, left).toBe(true)
  expect(await page.evaluate(() => CSS.highlights.get('curswarm')!.size)).toBe(0)
})

test('destroying half way through restores everything', async ({ page }) => {
  await open(page)
  const shot = await page.screenshot() // first: Playwright itself touches inputs to hide the caret
  const before = await html(page)
  await make(page)
  await page.evaluate(() => (window as any).s.seek(0.45))
  expect(await html(page)).not.toBe(before)
  await page.evaluate(() => (window as any).s.destroy())
  expect(await html(page)).toBe(before)
  expect(await differing(page, shot, await page.screenshot())).toBe('identical')
  expect(await page.locator('canvas').count()).toBe(0)
})

test('zero is an empty canvas', async ({ page }) => {
  await open(page)
  await make(page)
  await page.evaluate(() => (window as any).s.seek(0))
  const empty = await page.screenshot()
  await page.evaluate(() => { document.querySelector<HTMLElement>('#site')!.style.visibility = 'hidden'; document.querySelectorAll<HTMLElement>('#site *').forEach((e) => { e.style.visibility = 'hidden' }) })
  expect(await differing(page, empty, await page.screenshot())).toBe('identical')
})

test('the same moment looks the same from either direction', async ({ page }) => {
  await open(page)
  await make(page, { shy: false })
  await page.evaluate(() => { const s = (window as any).s; s.seek(0.1); s.seek(0.5) })
  const forward = await page.screenshot()
  await page.evaluate(() => { const s = (window as any).s; s.seek(0.95); s.seek(0.5) })
  expect(await differing(page, forward, await page.screenshot(), 1)).toBe('identical')
})

test('layout and text stay in the page while it builds', async ({ page }) => {
  await open(page)
  const read = () => page.evaluate(() => ({ h: document.querySelector('#site')!.getBoundingClientRect().height, t: document.querySelector<HTMLElement>('#site')!.textContent }))
  const before = await read()
  await make(page)
  await page.evaluate(() => (window as any).s.seek(0.3))
  expect(await read()).toEqual(before)
})

test('matching siblings are copied from the first', async ({ page }) => {
  await open(page)
  await make(page)
  const kinds = await page.evaluate(() => { const s = (window as any).s; s.seek(0); return s.lanes.flatMap((l: any) => l.steps.map((x: any) => x.kind)) })
  expect(kinds.filter((k: string) => k === 'copy').length).toBe(2)
  expect(kinds).toContain('media')
})

test('play resolves when finished, pause stops it, reverse empties it', async ({ page }) => {
  await open(page)
  await make(page, { duration: 0.8 })
  const r = await page.evaluate(async () => {
    const s = (window as any).s
    const log: string[] = []
    s.on('done', () => log.push('done')); s.on('pause', () => log.push('pause'))
    const first = s.play()
    await new Promise((f) => setTimeout(f, 250))
    s.pause(); await first
    const paused = s.progress
    await s.play(); const end = s.progress
    await s.reverse()
    return { log, paused, end, start: s.progress }
  })
  expect(r.log).toEqual(['pause', 'done'])
  expect(r.paused).toBeGreaterThan(0); expect(r.paused).toBeLessThan(1)
  expect(r.end).toBe(1); expect(r.start).toBe(0)
})

test('keeps its place when the target is resized', async ({ page }) => {
  await open(page)
  await make(page)
  await page.evaluate(() => { (window as any).s.seek(0.5); document.querySelector<HTMLElement>('#site')!.style.width = '500px' })
  await page.waitForTimeout(150)
  expect(await page.evaluate(() => (window as any).s.progress)).toBeCloseTo(0.5, 2)
  await page.evaluate(() => { (window as any).s.destroy() })
  expect(await page.locator('[data-curswarm-job]').count()).toBe(0)
})

test('reduced motion shows the finished page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  const before = await html(page)
  await make(page, { autoplay: true })
  await page.evaluate(() => (window as any).s.play())
  expect(await html(page)).toBe(before)
})

test('scrub follows the scroll position', async ({ page }) => {
  await open(page)
  await make(page)
  await page.evaluate(() => (window as any).s.scrub(() => scrollY / 1000))
  await page.evaluate(() => scrollTo(0, 400))
  await expect.poll(() => page.evaluate(() => (window as any).s.progress)).toBeCloseTo(0.4, 2)
  await page.evaluate(() => scrollTo(0, 100))
  await expect.poll(() => page.evaluate(() => (window as any).s.progress)).toBeCloseTo(0.1, 2)
})
