import { expect, test, type Page } from '@playwright/test'

const open = async (page: Page) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto('http://127.0.0.1:5188/?gl') // the full site, also on machines without a graphics card
  await page.waitForFunction(() => !document.documentElement.classList.contains('waiting'))
  return errors
}
const state = (page: Page) => page.evaluate(() => (window as any).__site.state())
const jump = async (page: Page, sheet: number, screens: number) => {
  const top = await page.evaluate(([i, s]) => { const c = (window as any).__site; c.tour(false); const y = c.sheets[i].start + s * c.state().H; scrollTo(0, y); return Math.round(y) }, [sheet, screens])
  await expect.poll(async () => Math.abs((await state(page)).cur - top)).toBeLessThan(2)
}

for (const [layer, share] of [[0, 0.3], [2, 3.4], [3, 0.7]] as const) {
  test(`the picture of layer ${layer} lines up with the page it replaces`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await open(page)
    await jump(page, layer, share - 0.01)
    // Each layer is built once. Wait for that.
    await expect.poll(() => page.evaluate((i) => (window as any).__site.sheets[i].swarms.every((w: any) => w.progress === 1), layer), { timeout: process.env.CI || process.env.GPU === 'off' ? 60_000 : 15_000 }).toBe(true)
    // The cursors, and the divider one of them may be holding, let go when the page leaves. The rulers move with the scroll.
    await page.addStyleTag({ content: '#crew,#you,#grips,.rule{display:none!important}' })
    await page.evaluate(() => { const c = (window as any).__site; c.sharp(); c.freeze(true) }) // the swarm and the colours hold still
    await page.waitForTimeout(150)
    const dom = await page.screenshot()
    await jump(page, layer, share + 0.003)
    expect((await state(page)).going).toBe(layer)
    await page.waitForTimeout(150)
    const gl = await page.screenshot()
    // Compare blurred to a tenth of the size: antialiasing may differ, positions and colours may not.
    // The comparison needs no moving page behind it, which is slow to draw without a GPU.
    const desk = await page.context().newPage()
    await page.close()
    const worst = await desk.evaluate(async (srcs) => {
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
    // Small text is antialiased differently (up to 55). A missing slider knob measures 171.
    expect(worst).toBeLessThan(70)
  })
}

test('jumping straight to the end leaves nothing behind', async ({ page }) => {
  const errors = await open(page)
  await jump(page, 4, 0.5)
  await page.waitForTimeout(200)
  expect(await page.locator('.named:visible, #marquee:visible, .label:visible, #stage .sheet.on').count()).toBe(0)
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
    const { sheets, state } = (window as any).__site
    scrollTo(0, sheets[4].start + state().H / 2)
    for (let i = 0; i < 6; i++) await new Promise<void>((next) => requestAnimationFrame(() => {
      const until = performance.now() + 300
      while (performance.now() < until); // a very slow frame
      next()
    }))
  })
  await expect.poll(async () => (await state(page)).at).toBe(4)
  expect(await page.locator('.named:visible').count()).toBe(0)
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
      const flying = document.documentElement.classList.contains('gl')
      const out: string[] = []
      const over: string[] = []
      if (document.documentElement.scrollWidth > innerWidth) out.push(`page is ${document.documentElement.scrollWidth} wide`)
      for (const s of document.querySelectorAll<HTMLElement>('.sheet')) {
        const o = s.getBoundingClientRect()
        for (const e of s.querySelectorAll<HTMLElement>('h1,h2,h3,p,button,label,pre,.board,.canvas,.lanes,.stage')) {
          const r = e.getBoundingClientRect()
          if (!r.width || e.closest('.canvas') && e.tagName === 'P') continue
          if (r.right > o.right + 1 || r.left < o.left - 1 || (flying && r.bottom > o.bottom + 1)) out.push(`${s.id}: ${e.tagName}.${e.className} ${Math.round(r.right - o.right)},${Math.round(r.bottom - o.bottom)}`)
        }
      }
      if (!flying) {
        document.documentElement.classList.add('gl')
        for (const s of document.querySelectorAll<HTMLElement>('.sheet')) if (s.scrollHeight > s.clientHeight + 4) over.push(`${s.id} is ${s.scrollHeight - s.clientHeight} too tall`)
      }
      return { flying, out, over }
    })
    // Only a phone on its side is too short for full-screen layers.
    expect(bad.flying, bad.over.join(', ')).toBe(name !== 'landscape phone')
    expect(bad.out).toEqual([])
    expect(errors).toEqual([])
  })
}

test('the tour scrolls by itself until you take over', async ({ page }) => {
  await open(page)
  const cur = async () => (await state(page)).cur
  expect((await state(page)).touring).toBe(true)
  await page.locator('#tour').click() // pause, which also skips the wait for the headline
  await page.locator('#tour').click()
  await expect.poll(cur).toBeGreaterThan(30)
  await page.mouse.move(400, 300)
  await page.mouse.wheel(0, 40)
  await expect.poll(async () => (await state(page)).touring).toBe(false)
  await expect(page.locator('#tour')).toHaveText('Auto-scroll')
  // Smooth scrolling runs out, sooner or later. A tour that went on would never stand still.
  await expect.poll(async () => { const here = await cur(); await page.waitForTimeout(400); return Math.abs(await cur() - here) }).toBeLessThan(2)
})

test('the page sets off by itself, and again when you leave it alone', async ({ page }) => {
  test.setTimeout(120_000)
  await open(page)
  const cur = async () => (await state(page)).cur
  await expect.poll(cur, { timeout: 60_000 }).toBeGreaterThan(30) // nobody touched anything
  expect(await page.evaluate(() => { const { bench } = (window as any).__site; return bench.progress })).toBe(1) // but not before the crew was done
  await page.mouse.move(400, 300)
  await page.mouse.wheel(0, 40)
  await expect.poll(async () => (await state(page)).touring).toBe(false)
  await expect.poll(async () => (await state(page)).touring, { timeout: 60_000 }).toBe(true)
})

test('it moves for visitors who have animations turned off too', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const errors = await open(page)
  const now = await state(page)
  expect(now.touring).toBe(true)
  expect(await page.locator('.hero [data-curswarm-job]').count()).toBeGreaterThan(0)
  await expect.poll(async () => (await state(page)).t).toBeGreaterThan(now.t + 0.3)
  expect(errors).toEqual([])
})

test('without WebGL it is a plain page that still gets built', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...a: unknown[]) { return kind === 'webgl2' ? null : (get as any).call(this, kind, ...a) } as any
  })
  const errors = await open(page)
  await page.locator('#tour').click()
  expect(await page.evaluate(() => document.documentElement.classList.contains('gl'))).toBe(false)
  // The headline gets its share of the first screen here too.
  expect(await page.evaluate(() => document.querySelector('#set')!.getBoundingClientRect().height / innerHeight)).toBeGreaterThan(0.45)
  for (const id of ['#panel', '#start']) {
    await page.locator(id).scrollIntoViewIfNeeded()
    await page.evaluate((s) => document.querySelector(s)!.scrollIntoView({ block: 'center' }), id)
    await expect.poll(() => page.locator(`${id} [data-curswarm-job]:not([data-curswarm-job=live])`).count()).toBe(0)
  }
  expect(errors).toEqual([])
})

const samples: Record<string, (page: Page) => Promise<void>> = {
  Dashboard: async (page) => {
    await page.locator('.dash').getByRole('button', { name: 'Year' }).click()
    await expect(page.locator('.bar-day')).toHaveCount(12)
    await expect(page.locator('.fact').first()).toContainText('16,120')
    await page.getByRole('checkbox', { name: 'Flat tyre, bike 118' }).click()
    await expect(page.getByRole('checkbox', { name: 'Flat tyre, bike 118' })).toBeChecked()
  },
  Shop: async (page) => {
    await page.getByRole('button', { name: 'Add Bats' }).click()
    await expect(page.locator('.sum strong')).toHaveText('€46')
    await page.locator('.shop').getByRole('button', { name: 'Sea' }).click()
    await expect(page.locator('.card:visible')).toHaveCount(1)
    await page.getByRole('button', { name: 'One Jellyfish fewer' }).click()
    await expect(page.locator('.line')).toHaveCount(1)
  },
  Planner: async (page) => {
    const plans = await page.locator('.plan').count()
    await page.getByRole('button', { name: 'Add on Mon at 11' }).click()
    await expect(page.locator('.plan')).toHaveCount(plans + 1)
    await page.getByRole('button', { name: 'New plan' }).click()
    await page.locator('.planner').getByRole('button', { name: 'Next' }).click()
    await page.locator('.planner').getByRole('button', { name: 'Back' }).click()
    await expect(page.getByRole('button', { name: 'New plan' })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'Clear done' }).click()
    await expect(page.locator('.plan')).toHaveCount(plans)
  },
  Beats: async (page) => {
    const pad = page.getByRole('button', { name: 'Kick, step 2', exact: true })
    await pad.click()
    await expect(pad).toHaveAttribute('aria-pressed', 'true')
    await page.locator('.beats').getByRole('button', { name: 'Play' }).click()
    await expect(page.locator('.pad.now')).toHaveCount(6)
    await page.locator('.beats').getByRole('button', { name: 'Broken' }).click()
    await expect(pad).toHaveAttribute('aria-pressed', 'false')
  },
}
for (const [name, use] of Object.entries(samples)) {
  test(`the sample page works: ${name}`, async ({ page }) => {
    test.setTimeout(120_000) // without a GPU the crew is slow
    await page.setViewportSize({ width: 1440, height: 900 }) // small frames leave out the repair list
    const errors = await open(page)
    await page.evaluate(() => (window as any).__site.tour(false))
    await page.locator('.wish').getByRole('button', { name }).click()
    await expect(page.locator(`#bench .${{ Dashboard: 'dash', Shop: 'shop', Planner: 'planner', Beats: 'beats' }[name]}`)).toHaveCount(1)
    await expect.poll(() => page.evaluate(() => { const { bench } = (window as any).__site; return bench.progress === 1 && !bench.playing }), { timeout: 90_000 }).toBe(true)
    await use(page)
    expect(errors).toEqual([])
  })
}

test('the crew makes one page after another until you use one', async ({ page }) => {
  test.setTimeout(60_000)
  await open(page)
  await page.evaluate(() => (window as any).__site.tour(false))
  await expect(page.locator('.dash')).toHaveCount(1)
  await expect(page.locator('.shop')).toHaveCount(1, { timeout: 40_000 })
  await page.locator('.shop h3').click()
  await page.waitForTimeout(9500)
  await expect(page.locator('.shop')).toHaveCount(1)
})

for (const [width, height] of [[1440, 900], [390, 844], [360, 640]]) {
  test(`every sample page fits its frame at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await open(page)
    await page.evaluate(() => (window as any).__site.tour(false))
    for (const name of ['Dashboard', 'Shop', 'Planner', 'Beats']) {
      await page.locator('.wish').getByRole('button', { name }).click()
      const bad = () => page.evaluate(() => {
        const o = document.querySelector('#bench')!.getBoundingClientRect()
        return [...document.querySelectorAll<HTMLElement>('#bench :is(h3,h4,button,strong,.gauge,img,output)')].flatMap((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > o.right || r.bottom > o.bottom || r.left < o.left || r.height < 8 && !e.matches('.gauge')) ? [`${e.tagName}.${e.className} ${e.textContent!.slice(0, 16)} ${Math.round(r.right - o.right)},${Math.round(r.bottom - o.bottom)} h${Math.round(r.height)}`] : [] })
      })
      await expect.poll(() => page.locator('#bench h3').innerText()).toBe({ Dashboard: 'Harbour Bikes', Shop: 'Plate shop', Beats: 'Beats' }[name] ?? await page.locator('.planner h3').innerText())
      expect(await bad(), name).toEqual([])
    }
    const tiny = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main *, #bench *')].filter((e) => e.getClientRects().length && [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12 && !e.closest('[aria-hidden=true]')).map((e) => `${e.tagName}.${e.className} ${getComputedStyle(e).fontSize} ${e.textContent!.slice(0, 20)}`))
    expect(tiny).toEqual([])
    const spills = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.lab-nav, .lab-title, .lab-block, .lab-stats, .lab-stats div, .note, .panel, .plate-page header, .plate-row figure, .plate-text, .visit, .visit div, .bill, .hour')].flatMap((e) => {
      const o = e.getBoundingClientRect(), r = document.createRange()
      r.selectNodeContents(e)
      const t = r.getBoundingClientRect()
      return t.bottom > o.bottom + 1 || t.right > o.right + 1 ? [`${e.className} ${Math.round(t.right - o.right)},${Math.round(t.bottom - o.bottom)}`] : []
    }))
    expect(spills).toEqual([])
    expect(await page.evaluate(() => document.querySelector('.plate-row')!.getBoundingClientRect().top - document.querySelector('.actions-row')!.getBoundingClientRect().bottom)).toBeGreaterThan(0)
  })
}

test('dragging a divider makes the words fill their new room', async ({ page }) => {
  const errors = await open(page)
  await page.evaluate(() => { (window as any).__site.tour(false) })
  await expect.poll(() => page.locator('.hero [data-curswarm-job]').count(), { timeout: 40_000 }).toBe(0)
  const word = () => page.locator('.tile b', { hasText: 'your' }).evaluate((b) => ({ word: b.getBoundingClientRect().width, tile: b.parentElement!.getBoundingClientRect().width, stretch: parseFloat(getComputedStyle(b).fontStretch) }))
  const grip = page.getByRole('separator', { name: 'your, page' })
  const to = async (share: number) => {
    const r = (await grip.boundingBox())!, set = (await page.locator('#set').boundingBox())!
    await page.mouse.move(r.x + 2, r.y + r.height / 2)
    await page.mouse.down()
    await page.mouse.move(set.x + set.width * share, r.y + r.height / 2, { steps: 5 })
    const now = await word()
    await page.mouse.up()
    return now
  }
  const slim = await to(0.3), wide = await to(0.7)
  expect(wide.stretch).toBeGreaterThan(slim.stretch + 10)
  for (const w of [slim, wide]) { expect(w.word).toBeLessThanOrEqual(w.tile); expect(w.word).toBeGreaterThan(w.tile * 0.8) }
  await grip.focus()
  const before = Number(await grip.getAttribute('aria-valuenow'))
  await page.keyboard.press('ArrowLeft')
  expect(Number(await grip.getAttribute('aria-valuenow'))).toBe(before - 2)
  expect(errors).toEqual([])
})

test('the crew keeps moving the dividers by itself', async ({ page }) => {
  await open(page)
  await page.evaluate(() => { (window as any).__site.tour(false) })
  await expect.poll(() => page.locator('.hero [data-curswarm-job]').count(), { timeout: 40_000 }).toBe(0)
  const values = () => page.locator('.grip').evaluateAll((all) => all.map((g) => g.getAttribute('aria-valuenow')).join())
  const before = await values()
  await expect.poll(values, { timeout: 20_000 }).not.toBe(before)
})

test('scrolling away early still leaves the first screen finished', async ({ page }) => {
  await open(page)
  await jump(page, 1, 0.3) // before the text beside the headline was begun
  await jump(page, 0, 0)
  await expect.poll(() => page.locator('.said [data-curswarm-job], .wish [data-curswarm-job]').count(), { timeout: 15_000 }).toBe(0)
  await expect(page.locator('.lead')).toBeVisible()
})
