import { expect, test } from '@playwright/test'

test('one tag is enough', async ({ page }) => {
  await page.goto('http://127.0.0.1:5199/tag.html')
  await page.waitForFunction(() => 'auto' in window)
  const progress = (sel: string) => page.evaluate((s) => (window as any).auto.swarms.get(document.querySelector(s)).progress, sel)
  await expect.poll(() => progress('main')).toBe(1)
  expect(await progress('section')).toBe(0) // still waiting to be seen
  await page.locator('#later').scrollIntoViewIfNeeded()
  await expect.poll(() => progress('section')).toBe(1)
  expect(await page.locator('[data-curswarm-job]').count()).toBe(0)
})

test('the React hook builds, survives strict mode and cleans up', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:5199/react.html')
  await expect(page.locator('#card')).toBeVisible()
  await expect.poll(() => page.evaluate(() => (window as any).swarm?.progress)).toBe(1)
  await page.getByRole('button').click()
  await page.getByRole('button').click()
  await page.waitForTimeout(150)
  await page.getByRole('button').click() // unmount while it is building
  await expect(page.locator('body > canvas')).toHaveCount(0)
  expect(await page.evaluate(() => CSS.highlights.get('curswarm')!.size)).toBe(0)
  expect(errors).toEqual([])
})
