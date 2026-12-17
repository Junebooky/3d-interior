import { test, expect } from '@playwright/test'
test('trace plan from image, inspect 3D and export without replacing 56A', async ({ page: p }) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  const btn = (name: string) => p.getByRole('button', { name, exact: true }).first()
  await expect(p.locator('.status')).toHaveText('저장됨')
  await btn('공간').click()
  await btn('새 도면 검토 · 베타').click()
  const png = await p.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 400
    c.height = 300
    c.getContext('2d')!.fillRect(20, 30, 360, 8)
    return c.toDataURL().split(',')[1]
  })
  await p
    .getByLabel('도면 불러오기')
    .setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
  await expect(p.getByAltText('원본 도면')).toBeVisible()
  await btn('검은 벽선 감지').click()
  await expect(p.locator('.planWork rect')).toHaveCount(1)
  await btn('3D 검토').click()
  await expect(p.locator('.plan3d canvas')).toBeVisible()
  const download = p.waitForEvent('download')
  await btn('JSON 저장').click()
  expect((await download).suggestedFilename()).toBe('HomeStudio-plan.json')
  expect(errors).toEqual([])
})
