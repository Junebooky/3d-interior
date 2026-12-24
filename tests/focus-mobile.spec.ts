import { test, expect } from '@playwright/test'
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
test('pinch scales 3D both ways without triggering a tap or changing page zoom', async ({ page }) => {
  await page.goto('/?showcase=0')
  const viewport = page.locator('.viewport')
  await expect(viewport).toHaveAttribute('data-zoom', '1.0000')
  const client = await page.context().newCDPSession(page)
  async function touch(type: 'touchStart' | 'touchMove' | 'touchEnd', r: number) {
    await client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: r ? [-1, 1].map((s, id) => ({ id, x: 195 + s * r, y: 355 })) : [],
    })
  }
  await touch('touchStart', 42)
  await touch('touchMove', 92)
  await expect.poll(async () => Number(await viewport.getAttribute('data-zoom'))).toBeGreaterThan(1.8)
  await touch('touchMove', 32)
  await touch('touchEnd', 0)
  await expect.poll(async () => Number(await viewport.getAttribute('data-zoom'))).toBeLessThan(0.9)
  expect(await page.evaluate(() => visualViewport?.scale)).toBe(1)
  await expect(page.locator('.elevate')).toHaveCount(0)
  await page.getByTitle('전체 보기', { exact: true }).tap()
  await expect(viewport).toHaveAttribute('data-zoom', '1.0000')
})
