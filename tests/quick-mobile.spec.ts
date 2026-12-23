import { test, expect } from '@playwright/test'
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
test('selected furniture tools stay on screen on a phone', async ({ page: p }) => {
  await p.goto('/?showcase=0')
  await p.getByRole('button', { name: '2D 평면', exact: true }).first().tap()
  await p.getByRole('button', { name: '가구', exact: true }).first().tap()
  await p.locator('.catalog button').first().tap()
  const bar = p.locator('.elevate')
  await expect(bar).toBeVisible()
  await expect
    .poll(async () => {
      const box = await bar.boundingBox()
      return !!box && box.x >= 0 && box.x + box.width <= 391 && box.y >= 0
    })
    .toBeTruthy()
  await p.getByTitle('위치 잠금', { exact: true }).tap()
  await expect(p.getByLabel('중심 X', { exact: true })).toBeDisabled()
  await p.getByTitle('위치 잠금 해제').tap()
  await p.getByTitle('잠시 숨기기').tap()
  await p.locator('.revealItems').tap()
  await expect(p.locator('.revealItems')).toHaveCount(0)
})
