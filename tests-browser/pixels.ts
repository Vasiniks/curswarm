import type { Page } from '@playwright/test'

/** Pixels that differ between two screenshots. */
export const differing = (page: Page, a: Buffer, b: Buffer, ignore = 0) =>
  page.evaluate(async ({ srcs, ignore }) => {
    const [x, y] = await Promise.all(srcs.map(async (s) => {
      const img = new Image(); img.src = s; await img.decode()
      const c = new OffscreenCanvas(img.width, img.height).getContext('2d')!
      c.drawImage(img, 0, 0)
      return c.getImageData(0, 0, img.width, img.height)
    }))
    let n = 0, top = 1e9, left = 1e9, bottom = 0, right = 0, max = 0
    for (let i = 0; i < x.data.length; i += 4) {
      const d = Math.max(Math.abs(x.data[i] - y.data[i]), Math.abs(x.data[i + 1] - y.data[i + 1]), Math.abs(x.data[i + 2] - y.data[i + 2]))
      if (d > ignore) { n++; max = Math.max(max, d); const px = (i / 4) % x.width, py = Math.floor(i / 4 / x.width); top = Math.min(top, py); left = Math.min(left, px); bottom = Math.max(bottom, py); right = Math.max(right, px) }
    }
    return n ? `${n} pixels differ by up to ${max} in ${left},${top} to ${right},${bottom}` : 'identical'
  }, { srcs: [a, b].map((s) => `data:image/png;base64,${s.toString('base64')}`), ignore })
