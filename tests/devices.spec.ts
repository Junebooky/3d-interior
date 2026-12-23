import { readFileSync } from 'node:fs'
import type { CloudRow } from '../src/cloudTour.ts'
import { test, expect, type Page } from '@playwright/test'
import type { Project } from '../src/project.ts'
test('two isolated browser profiles exchange a design and preserve divergent edits', async ({
  browser,
}) => {
  test.setTimeout(170000)
  let pano: CloudRow | undefined,
    uploads = 0,
    downloads = 0
  const file = readFileSync('src/panoramas/living.jpg')
  const a = await browser.newPage(),
    b = await browser.newPage()
  const owner = '03704a80-6838-4236-b132-5ba315bb1a07'
  let version = 0,
    doc: Project | undefined
  const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).first()
  async function connect(p: Page) {
    await p.route('https://*.supabase.co/**', async (route) => {
      const req = route.request(),
        u = new URL(req.url())
      if (u.pathname.includes('/auth/'))
        return route.fulfill({
          json: {
            access_token: 'mock',
            refresh_token: 'refresh',
            expires_in: 3600,
            token_type: 'bearer',
            user: { id: owner, email: 'studio@example.com' },
          },
        })
      if (u.pathname.endsWith('/storage_bytes')) return route.fulfill({ json: pano ? file.length : 0 })
      if (u.pathname.endsWith('/panoramas')) {
        if (req.method() === 'POST') {
          pano = req.postDataJSON()
          return route.fulfill({ status: 201, body: '' })
        }
        return route.fulfill({ json: pano ? [pano] : [] })
      }
      if (u.pathname.includes('/storage/v1/object/')) {
        expect(u.pathname).toContain('/home-studio-private/' + owner + '/panoramas/')
        if (req.method() === 'POST') {
          expect(req.postDataBuffer()?.includes(file)).toBe(true)
          uploads++
          return route.fulfill({ json: { Key: 'test' } })
        }
        downloads++
        return route.fulfill({ contentType: 'image/jpeg', body: file })
      }
      if (!u.pathname.endsWith('/projects')) return route.fulfill({ json: [] })
      if (u.searchParams.get('select') === 'document') return route.fulfill({ json: { document: doc } })
      if (req.method() === 'GET') return route.fulfill({ json: version ? [{ revision: version }] : [] })
      if (req.method() === 'PATCH') expect(u.searchParams.get('revision')).toEqual('eq.' + version)
      doc = req.postDataJSON().document
      return route.fulfill({ json: [{ revision: ++version }] })
    })
    await p.goto('/')
    await button(p, '2D 평면').click()
    await p.locator('button.save').click()
    await p.getByLabel('이메일', { exact: true }).fill('studio@example.com')
    await p.getByLabel('비밀번호', { exact: true }).fill('test-only')
    await button(p, '로그인').click()
  }
  async function edit(p: Page) {
    await button(p, '가구').click()
    await p.locator('.catalog button').first().click()
  }
  await connect(a)
  await edit(a)
  await a.locator('button.save').click()
  await button(a, '현재 시안으로 동기화 시작').click()
  await expect(a.locator('button.save')).toContainText('v1')
  await connect(b)
  // A factory project pulls automatically without prompting or uploading.
  await expect(b.locator('button.save')).toContainText('v1')
  await expect(b.locator('.studioCloud')).toContainText('가구 6개')
  await edit(a)
  await expect(a.locator('button.save')).toContainText('v2', { timeout: 18000 })
  await button(b, '지금 확인').click()
  await expect(b.locator('button.save')).toContainText('v2', { timeout: 12000 })
  await button(a, '실사 VR').click()
  await button(a, '이미지 관리').click()
  await a.locator('.photoTour input[type=file]').setInputFiles('src/panoramas/living.jpg')
  await expect(a.locator('.tourReview')).toBeVisible({ timeout: 22000 })
  expect(uploads).toBe(0)
  await button(a, '현재 시안으로 등록').click()
  await expect.poll(() => pano?.bytes, { timeout: 20000 }).toBe(file.length)
  await button(a, '이미지 관리').click()
  await button(a, '현재 승인본 올리기').click()
  await expect(a.locator('.tourCloud')).toContainText('원본 저장 완료', { timeout: 10000 })
  expect(uploads).toBe(1)
  await button(a, 'VR 나가기').click()
  await button(b, '실사 VR').click()
  await expect(b.locator('.tourHeading')).toContainText('클라우드 원본', { timeout: 22000 })
  expect(downloads).toBe(1)
  await button(b, 'VR 나가기').click()
  const n = doc!.layouts[0].items.length
  await edit(b)
  await expect(b.locator('button.save')).toContainText('v3', { timeout: 18000 })
  expect(doc!.layouts[0].items.length).toEqual(n + 1)
  await edit(a)
  await expect(a.locator('button.save')).toContainText('확인 필요', { timeout: 18000 })
  expect(version).toBe(3)
  await a.close()
  await b.close()
})
