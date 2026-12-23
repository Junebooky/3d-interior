import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { build } from '../src/architecture.ts'
import { create, initial, type Project } from '../src/project.ts'
import { revision as tourRevision, tourShot } from '../src/tour-data.ts'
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

test('anonymous visitor loads published showcase project and shared 4K VR panoramas from Supabase Storage', async ({
  page,
}) => {
  const showcaseProject = initial()
  showcaseProject.layouts[0].name = '공개 대표 시안'
  showcaseProject.layouts[0].items.push(create('homeSofa'))
  const rev = tourRevision(showcaseProject)
  const h = build(showcaseProject.config, showcaseProject.doorWidths, showcaseProject.mirrored)
  const plan = { w: h.w, d: h.d, rooms: h.rooms, parts: h.parts.filter((p) => p.role === 'wall' || p.role === 'frame') }
  const livingJpg = readFileSync(resolve('src/panoramas/living.jpg'))
  const kitchenJpg = readFileSync(resolve('src/panoramas/kitchen.jpg'))
  const fetchedObjects: string[] = []

  await page.route('**/api/render-tour/artifacts', (r) => r.fulfill({ status: 404, body: '' }))
  await page.route('https://*.supabase.co/**', async (r) => {
    const url = new URL(r.request().url())
    if (url.pathname.endsWith('/public_showcase')) {
      return r.fulfill({
        json: {
          document: showcaseProject,
          revision: 4,
          updated_at: '2026-12-23T06:00:00Z',
        },
      })
    }
    if (url.pathname.endsWith('/public_panoramas')) {
      return r.fulfill({
        json: [
          {
            station_id: 'living',
            object_path: 'owner/default/living.jpg',
            width: 4096,
            bytes: livingJpg.length,
            capture: { revision: rev, camera: tourShot(showcaseProject, 'living'), plan },
            updated_at: '2026-12-23T06:00:00Z',
          },
          {
            station_id: 'master',
            object_path: 'owner/default/master.jpg',
            width: 4096,
            bytes: kitchenJpg.length,
            capture: { revision: rev, camera: tourShot(showcaseProject, 'master'), plan },
            updated_at: '2026-12-23T06:00:00Z',
          },
        ],
      })
    }
    if (url.pathname.includes('/storage/v1/object/public/home-studio-public/')) {
      fetchedObjects.push(url.pathname)
      const body = url.pathname.endsWith('/master.jpg') ? kitchenJpg : livingJpg
      return r.fulfill({ status: 200, contentType: 'image/jpeg', body })
    }
    return r.fulfill({ json: [] })
  })

  await page.goto('/?showcase=1')
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first()
  await expect(page.locator('.status')).toHaveText('저장됨', { timeout: 20000 })
  await button('실사 VR').click()
  const dialog = page.locator('.photoTour')
  const ready = () => expect(dialog.locator('.tourFrame')).toHaveAttribute('aria-busy', 'false', { timeout: 20000 })
  await ready()
  await expect(dialog.locator('.tourHeading')).toContainText('Blender Cycles · 공개 대표 시안')
  expect(fetchedObjects.some((p) => p.endsWith('/living.jpg'))).toBe(true)

  await dialog.locator('.photo-navigation-map').getByRole('button', { name: '촬영 지점 안방', exact: true }).click()
  await expect(dialog.locator('.tourHeading strong')).toHaveText('안방', { timeout: 15000 })
  await ready()
  await expect(dialog.locator('.tourHeading')).toContainText('Blender Cycles · 공개 대표 시안')
  expect(fetchedObjects.some((p) => p.endsWith('/master.jpg'))).toBe(true)
})
