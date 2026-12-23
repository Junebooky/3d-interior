import { test, expect } from '@playwright/test'
test('reviewing a split panorama preserves both originals and releases the comparison viewer', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/api/render-tour/artifacts', (r) => r.fulfill({ json: { ok: false } }))
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first()
  await button('2D 평면').click()
  await button('실사 VR').click()
  for (const name of ['living', 'kitchen']) {
    await button('이미지 관리').click()
    await page.locator('.photoTour input[type=file]').setInputFiles('src/panoramas/' + name + '.jpg')
    await button('현재 시안으로 등록').click()
    await expect(page.locator('.tourReview')).toHaveCount(0, { timeout: 16000 })
  }
  await button('이미지 관리').click()
  await button('동일 시점 비교').click()
  await button('좌우 분할').click()
  const cut = page.getByRole('slider', { name: '비교 경계' })
  await expect(cut).toBeVisible({ timeout: 22000 })
  await cut.press('ArrowRight')
  await expect(cut).toHaveValue('51')
  await page.mouse.move(400, 400)
  await page.mouse.wheel(0, 150)
  await expect(page.locator('.splitSphere canvas')).toBeVisible()
  await button('비교 닫기').click()
  await expect(page.locator('.splitSphere')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('official catalogue draft keeps the product code and applies only on request', async ({ page }) => {
  await page.goto('/')
  const b = (name: string) => page.getByRole('button', { name, exact: true }).first()
  await b('2D 평면').click()
  await b('마감').click()
  await page
    .getByRole('navigation', { name: '마감 카테고리' })
    .getByRole('button', { name: '내 자재', exact: true })
    .click()
  const lib = page.locator('.samples')
  await lib.locator('.productLibrary summary').click()
  await lib.locator('.productLibrary button').filter({ hasText: 'OZ824' }).click()
  await expect(lib.getByLabel('제품 코드')).toHaveValue('OZ824')
  await expect(lib.locator('.sample-row')).toHaveCount(0)
  await b('등록하고 적용').click()
  await expect(lib.locator('.sample-row')).toContainText('OZ824')
})
