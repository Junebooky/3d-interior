import { test, expect } from '@playwright/test'
import type { Project } from '../src/project.ts'
test('sync connects once, saves with an expected revision and stops on conflict', async ({ page }) => {
  let revision = 0
  let doc: Project | undefined
  const id = 'ada52eb4-5c69-4245-b864-6e63a6394f03'
  await page.route('https://*.supabase.co/**', async (r) => {
    const req = r.request(),
      url = new URL(req.url())
    if (url.pathname.includes('/auth/'))
      return r.fulfill({
        json: {
          access_token: 'test-token',
          refresh_token: 'refresh',
          expires_in: 3600,
          token_type: 'bearer',
          user: { id, email: 'test@example.com' },
        },
      })
    if (!url.pathname.endsWith('/projects')) return r.fulfill({ json: [] })
    expect(req.headers()['accept-profile'] ?? req.headers()['content-profile']).toBe('home_studio')
    if (url.searchParams.get('select') === 'document') return r.fulfill({ json: { document: doc } })
    if (req.method() === 'GET') return r.fulfill({ json: revision ? [{ revision, document: doc }] : [] })
    if (req.method() === 'PATCH') expect(url.searchParams.get('revision')).toBe('eq.' + revision)
    doc = req.postDataJSON().document
    return r.fulfill({ json: [{ revision: ++revision }] })
  })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first()
  await button('2D 평면').click()
  await page.locator('button.save').click()
  await page.getByLabel('이메일', { exact: true }).fill('test@example.com')
  await page.getByLabel('비밀번호', { exact: true }).fill('testing-only')
  await button('로그인').click()
  await button('현재 시안으로 동기화 시작').click()
  await expect(page.locator('.studioCloud')).toContainText('동기화 완료 · v1')
  await button('가구').click()
  await page.locator('.catalog button').first().click()
  await expect.poll(() => revision, { timeout: 16000 }).toBe(2)
  const len = doc!.layouts[0].items.length
  revision = 3
  await button('가구').click()
  await page.locator('.catalog button').first().click()
  await expect(page.locator('button.save')).toContainText('확인 필요', { timeout: 15000 })
  expect(doc!.layouts[0].items.length).toEqual(len)
  await page.locator('button.save').click()
  await button('클라우드 v3 불러오기').click()
  await expect(page.locator('.studioCloud')).toContainText('동기화 완료 · v3')
})
