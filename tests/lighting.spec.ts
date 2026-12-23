import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { initial, create } from '../src/project.ts'
test('preview time of day and save a separate lighting layout', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const b = (name: string) => page.getByRole('button', { name, exact: true }).first()
  await b('조명').click()
  for (const n of ['아침', '한낮', '노을', '야간']) await b(n).click()
  await expect(b('실사 VR')).toBeDisabled()
  await b('원본 보기').click()
  await expect(b('실사 VR')).toBeEnabled()
  await b('야간').click()
  await page.locator('.timeOptions button').filter({ hasText: '주백색' }).click()
  await page.getByLabel('천장등', { exact: true }).press('ArrowLeft')
  await b('새 조명 시안 저장').click()
  await b('저장').click()
  const done = page.waitForEvent('download')
  await b('모든 시안 내보내기').click()
  const p = JSON.parse(readFileSync(await (await done).path(), 'utf8'))
  expect(p.layouts[0].style.lighting).toBeUndefined()
  expect(p.layouts[2].style.lighting).toEqual({ period: 'night', kelvin: 4000, ceiling: 84, lamp: 75 })
  expect(p.layouts[2].items).toEqual(p.layouts[0].items)
  expect(errors).toEqual([])
})
test('a recovery code claims the backup on an empty account and pulls it once', async ({ page }) => {
  const p = initial()
  p.layouts[0].items.push(create('homeSofa'), create('homeBed'), create('homeLiftTable'))
  let claims = 0
  await page.route('https://*.supabase.co/**', (r) => {
    const url = new URL(r.request().url())
    if (url.pathname.includes('/auth/'))
      return r.fulfill({
        json: {
          access_token: 'mock',
          refresh_token: 'mock',
          expires_in: 3600,
          token_type: 'bearer',
          user: { id: 'test', email: 'test@example.com' },
        },
      })
    if (url.pathname.endsWith('/claim_backup')) {
      claims++
      return r.fulfill({ json: true })
    }
    if (url.pathname.endsWith('/projects') && claims)
      return r.fulfill({
        json: url.searchParams.get('select') === 'document' ? { document: p } : [{ revision: 1 }],
      })
    return r.fulfill({ json: [] })
  })
  await page.goto('/')
  await page.locator('button.save').click()
  await page.getByLabel('이메일', { exact: true }).fill('test@example.com')
  await page.getByLabel('비밀번호', { exact: true }).fill('test-only')
  await page.getByRole('button', { name: '로그인', exact: true }).click()
  await page.getByLabel('일회용 복구 코드').fill('a'.repeat(32))
  await page.getByRole('button', { name: '백업을 이 계정에 연결' }).click()
  await expect(page.locator('.studioCloud')).toContainText('가구 8개', { timeout: 15000 })
  expect(claims).toBe(1)
})
