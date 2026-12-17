import { test, expect } from '@playwright/test'
test('link suggestions require review and do not replace measured dimensions', async ({ page: p }) => {
  await p.route('**/api/analyze', (r) =>
    r.fulfill({ json: { name: '테스트 소파', brand: 'Studio', w: 2900, d: 950, h: 910 } }),
  )
  await p.goto('/')
  const btn = (name: string) => p.getByRole('button', { name, exact: true }).first()
  await expect(p.locator('.status')).toHaveText('저장됨')
  await btn('가구').click()
  await btn('＋ 제품 등록').click()
  await p.locator('.assetForm textarea').fill('https://example.org/item')
  await p.getByLabel('w 출처').selectOption('실측')
  await btn('제품 링크 분석').click()
  await expect(btn('내 제품에 저장')).toBeDisabled()
  await btn('검토 후 적용').click()
  await btn('내 제품에 저장').click()
  await expect(p.locator('.assetRow')).toContainText('2800 × 950 × 910')
})
test('local OCR reads a product triplet and a selectable plan measurement', async ({ page: p }) => {
  test.skip(!process.env.TEST_OCR, 'requires local Tesseract and Pillow')
  await p.goto('/')
  const btn = (name: string) => p.getByRole('button', { name, exact: true }).first()
  const fixture = async (text: string) => ({
    name: 'dimensions.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      await p.evaluate((t) => {
        const c = document.createElement('canvas')
        c.width = 880
        c.height = 260
        const ctx = c.getContext('2d')!
        ctx.fillStyle = 'white'
        ctx.fillRect(0, 0, 880, 260)
        ctx.fillStyle = 'black'
        ctx.font = '46px sans-serif'
        ctx.fillText(t, 55, 100)
        return c.toDataURL().split(',')[1]
      }, text),
      'base64',
    ),
  })
  await expect(p.locator('.status')).toHaveText('저장됨')
  await btn('가구').click()
  await btn('＋ 제품 등록').click()
  await p.getByLabel('참고 사진').setInputFiles(await fixture('2450 x 930 x 850 mm'))
  await btn('사진 규격 읽기').click()
  await btn('검토 후 적용').click({ timeout: 20000 })
  await btn('내 제품에 저장').click()
  await expect(p.locator('.assetRow')).toContainText('2450 × 930 × 850')
  await btn('공간').click()
  await p.locator('.space-plan summary').click()
  await btn('새 도면 검토 · 베타').click()
  await p.getByLabel('도면 불러오기').setInputFiles(await fixture('3700      2700      3400'))
  await btn('도면 치수 읽기').click()
  await btn('3700').click({ timeout: 20000 })
  const svg = p.locator('.planWork svg')
  await svg.click({ position: { x: 30, y: 30 } })
  let suggested = ''
  p.once('dialog', async (d) => {
    suggested = d.defaultValue()
    await d.accept(suggested)
  })
  await svg.click({ position: { x: 430, y: 30 } })
  expect(suggested).toBe('3700')
  await expect(p.getByLabel('이미지 전체 폭')).not.toHaveValue('14000')
})
test('save a named floor plan and reopen it after refresh', async ({ page: p }) => {
  const btn = (name: string) => p.getByRole('button', { name, exact: true }).first()
  async function open() {
    await p.goto('/')
    await expect(p.locator('.status')).toHaveText('저장됨')
    await btn('공간').click()
    await p.locator('.space-plan summary').click()
    await btn('새 도면 검토 · 베타').click()
    await p.locator('.planShelf summary').click()
  }
  await open()
  await p.getByLabel('도면 불러오기').setInputFiles('examples/room.json')
  await expect(btn('3D 검토')).toBeEnabled()
  await p.getByLabel('도면 이름').fill('84A 예시')
  await btn('이 브라우저에 저장').click()
  await expect(btn('84A 예시')).toBeVisible()
  await open()
  await btn('84A 예시').click()
  await expect(p.locator('.planWork rect')).toHaveCount(8)
})

test('Coupang paste previews a frame desk, places and persists it', async ({ page: p }) => {
  test.setTimeout(90000)
  await p.goto('/')
  const btn = (name: string) => p.getByRole('button', { name, exact: true }).first()
  await expect(p.locator('.status')).toHaveText('저장됨')
  await btn('가구').click()
  await btn('＋ 제품 등록').click()
  await p.locator('.assetForm textarea').evaluate((el, url) => {
    const dt = new DataTransfer()
    dt.setData('text/plain', url)
    el.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }))
  }, 'https://www.coupang.com/vp/products/8837525213?')
  await expect(p.locator('.reviewProduct')).toContainText('코멧', { timeout: 55000 })
  await expect(p.locator('.reviewProduct')).toContainText('740 mm · 미확인')
  await btn('검토 후 저장·배치').click()
  await expect(p.getByLabel('가로', { exact: true })).toHaveValue('1200')
  await expect(p.locator('.status')).toHaveText('저장됨')
  await p.reload()
  await expect(p.locator('.status')).toHaveText('저장됨')
  await btn('가구').click()
  await expect(p.locator('.assetRow')).toContainText('1200 × 600 × 740')
})

test('material link fills the draft without applying a finish', async ({ page: p }) => {
  await p.route('**/api/analyze', (r) =>
    r.fulfill({ json: { name: '스톤 타일', sku: 'ABC', text: '규격 30 × 60 cm' } }),
  )
  await p.goto('/')
  await expect(p.locator('.status')).toHaveText('저장됨')
  await p.getByRole('button', { name: '마감', exact: true }).first().click()
  const lib = p.locator('.samples')
  await p.getByRole('navigation', { name: '마감 카테고리' }).getByRole('button', { name: '내 자재', exact: true }).click()
  await lib.getByLabel('제품 링크').fill('https://example.org/tile')
  await lib.getByText('자재 링크 분석').click()
  await expect(lib.getByLabel('자재 이름')).toHaveValue('스톤 타일')
  await expect(lib.getByLabel('제품 코드')).toHaveValue('ABC')
  await expect(lib.getByLabel('타일 규격 (mm)')).toHaveValue('300x600')
  await expect(lib.locator('h3').first()).toContainText('(0)')
})
