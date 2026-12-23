import { test, expect } from '@playwright/test'
test('route selection draws a measured route on the plan and resets on width change', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      if (/^거실 · [\d.]+ m$/.test(args[0])) this.canvas.dataset.route = args[0]
      original.apply(this, args)
    }
  })
  await page.goto('/')
  await page.getByRole('button', { name: '스타일링', exact: true }).click()
  const box = page.locator('.routeAudit')
  await box.locator('summary').click()
  await box.getByRole('button', { name: /거실/ }).click()
  await expect(box).toContainText('거실까지 약')
  await expect(page.locator('canvas[data-route]').first()).toBeVisible()
  await box.getByLabel('통과 폭').selectOption('750')
  await expect(box).not.toContainText('거실까지 약')
  await box.getByRole('button', { name: /주방/ }).click()
  await box.getByRole('button', { name: '도면 표시 지우기' }).click()
  await expect(box.locator('[aria-pressed=true]')).toHaveCount(0)
  expect(errors).toEqual([])
})
