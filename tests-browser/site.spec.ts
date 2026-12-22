import { expect, test, type Page } from '@playwright/test'

const open = async (page: Page) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto('http://127.0.0.1:5188/')
  await page.waitForFunction(() => !document.documentElement.classList.contains('waiting'))
  return errors
}
const state = (page: Page) => page.evaluate(() => (window as any).__cave.state())
const jump = async (page: Page, sheet: number, screens: number) => {
  const top = await page.evaluate(([i, s]) => { const c = (window as any).__cave; const y = c.sheets[i].start + s * c.state().H; scrollTo(0, y); return Math.round(y) }, [sheet, screens])
  await expect.poll(async () => Math.abs((await state(page)).cur - top)).toBeLessThan(2)
}

test('the falling picture lines up with the page it replaces', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page)
  await jump(page, 3, 0.4)
  await page.evaluate(() => document.querySelectorAll('[data-curswarm-job]').length)
  await page.waitForTimeout(4600) // the playground builds itself once
  const dom = await page.screenshot()
  await jump(page, 3, 0.7 + 1.35 * 0.002)
  expect((await state(page)).falling).toBe(3)
  await page.addStyleTag({ content: '#fallers{display:none!important}' })
  const gl = await page.screenshot()
  // Compare blurred to a tenth of the size: antialiasing may differ, positions and colours may not.
  const worst = await page.evaluate(async (srcs) => {
    const [a, b] = await Promise.all(srcs.map(async (s) => {
      const i = new Image(); i.src = s; await i.decode()
      const c = new OffscreenCanvas(144, 90).getContext('2d')!
      c.imageSmoothingQuality = 'high'; c.drawImage(i, 0, 0, 144, 90)
      return c.getImageData(0, 0, 144, 90).data
    }))
    let w = 0
    for (let i = 0; i < a.length; i++) w = Math.max(w, Math.abs(a[i] - b[i]))
    return w
  }, [dom, gl].map((s) => `data:image/png;base64,${s.toString('base64')}`))
  // Small text is antialiased differently (about 35). A missing slider knob measures 171.
  expect(worst).toBeLessThan(45)
})

test('jumping straight to the end leaves nothing behind', async ({ page }) => {
  const errors = await open(page)
  await jump(page, 4, 0.5)
  await page.waitForTimeout(200)
  expect(await page.locator('canvas:visible').count()).toBe(0)
  expect(await page.locator('.faller:visible').count()).toBe(0)
  expect((await state(page)).at).toBe(4)
  await jump(page, 0, 0)
  await expect.poll(async () => (await state(page)).at).toBe(0)
  await expect(page.locator('h1')).toBeVisible()
  expect(errors).toEqual([])
})

test('a layer skipped between two slow frames stops building', async ({ page }) => {
  await open(page)
  await jump(page, 2, 1.5) // half built
  expect(await page.locator('#board [data-curswarm-job]').count()).toBeGreaterThan(0)
  await page.evaluate(async () => {
    const { sheets, state } = (window as any).__cave
    scrollTo(0, sheets[4].start + state().H / 2)
    for (let i = 0; i < 6; i++) await new Promise<void>((next) => requestAnimationFrame(() => {
      const until = performance.now() + 300
      while (performance.now() < until); // a very slow frame
      next()
    }))
  })
  await expect.poll(async () => (await state(page)).at).toBe(4)
  expect(await page.locator('canvas:visible').count()).toBe(0)
  expect(await page.locator('#board [data-curswarm-job]').count()).toBe(0)
})

test('the scroll layer builds going down and empties going up', async ({ page }) => {
  await open(page)
  const left = () => page.locator('#board [data-curswarm-job]').count()
  await jump(page, 2, 0.3); const early = await left()
  await jump(page, 2, 3.3); expect(await left()).toBe(0)
  await jump(page, 2, 0.3); expect(await left()).toBe(early)
  expect(early).toBeGreaterThan(5)
})

test('keyboard focus brings its layer with it', async ({ page }) => {
  await open(page)
  await page.locator('#words').focus()
  await expect.poll(async () => (await state(page)).at).toBe(3)
})

test('the playground builds what you type', async ({ page }) => {
  await open(page)
  await jump(page, 3, 0.4)
  await page.locator('#words').fill('Hello from the test')
  await page.locator('#seconds').fill('1')
  await page.getByRole('button', { name: 'Build', exact: true }).click()
  await expect(page.locator('#lab-title')).toHaveText('Hello from the test')
  await expect(page.locator('#recipe')).toContainText('duration: 1')
  await expect.poll(() => page.locator('#lab [data-curswarm-job]').count()).toBe(0)
})

for (const [name, width, height] of [['phone', 390, 844], ['small phone', 360, 640], ['tablet', 820, 1180], ['laptop', 1280, 680], ['wide', 2200, 1000], ['landscape phone', 844, 390]] as const) {
  test(`nothing is cut off on a ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const errors = await open(page)
    await page.waitForTimeout(400)
    const bad = await page.evaluate(() => {
      const caving = document.documentElement.classList.contains('caving')
      const out: string[] = []
      const over: string[] = []
      if (document.documentElement.scrollWidth > innerWidth) out.push(`page is ${document.documentElement.scrollWidth} wide`)
      for (const s of document.querySelectorAll<HTMLElement>('.sheet')) {
        const o = s.getBoundingClientRect()
        for (const e of s.querySelectorAll<HTMLElement>('h1,h2,h3,p,button,label,pre,.board,.canvas,.lanes,.mosaic,.stage')) {
          const r = e.getBoundingClientRect()
          if (!r.width || e.closest('.hint') || e.closest('.canvas') && e.tagName === 'P') continue
          if (r.right > o.right + 1 || r.left < o.left - 1 || (caving && r.bottom > o.bottom + 1)) out.push(`${s.id}: ${e.tagName}.${e.className} ${Math.round(r.right - o.right)},${Math.round(r.bottom - o.bottom)}`)
        }
      }
      if (!caving) {
        document.documentElement.classList.add('caving')
        for (const s of document.querySelectorAll<HTMLElement>('.sheet')) if (s.scrollHeight > s.clientHeight + 4) over.push(`${s.id} is ${s.scrollHeight - s.clientHeight} too tall`)
      }
      return { caving, out, over }
    })
    // Only a phone on its side is too short for full-screen layers.
    expect(bad.caving, bad.over.join(', ')).toBe(name !== 'landscape phone')
    expect(bad.out).toEqual([])
    expect(errors).toEqual([])
  })
}

test('reduced motion gives a plain, finished page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const errors = await open(page)
  expect(await page.evaluate(() => document.documentElement.classList.contains('caving'))).toBe(false)
  expect(await page.locator('[data-curswarm-job]').count()).toBe(0)
  await expect(page.locator('h1')).toBeVisible()
  expect(errors).toEqual([])
})
