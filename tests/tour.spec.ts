import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'

test('photo mode isolates the editor and supports review, replace, restore and a live fallback', async ({
  page,
}) => {
  test.setTimeout(210000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/api/render-tour/artifacts', (route) => route.fulfill({ json: { ok: false, results: [] } }))
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first()
  const dialog = page.locator('.photoTour')
  const ready = () =>
    expect(dialog.locator('.tourFrame')).toHaveAttribute('aria-busy', 'false', { timeout: 20000 })
  await button('2D 평면').click()
  await button('실사 VR').click()
  await ready()
  await expect(dialog.locator('.tourHeading')).toContainText('Blender')
  const map = dialog.locator('.photo-navigation-map')
  await expect(map).toBeVisible()
  await expect(map).toHaveClass(/dark/)
  await expect(dialog.locator('.tourStations')).toHaveCount(0)
  await expect(dialog.locator('.tourNav')).toHaveCount(0)
  // Minimap sits at the bottom by default and can be repositioned by dragging.
  const startBox = (await map.boundingBox())!
  const vp = page.viewportSize()!
  expect(startBox.y + startBox.height).toBeGreaterThan(vp.height * 0.5)
  const dragHandle = map.getByRole('button', { name: /미니맵 위치 이동/ })
  const handleBox = (await dragHandle.boundingBox())!
  await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(handleBox.x - 140, handleBox.y - 120, { steps: 6 })
  await page.mouse.up()
  const movedBox = (await map.boundingBox())!
  expect(movedBox.x).toBeLessThan(startBox.x - 80)
  expect(movedBox.y).toBeLessThan(startBox.y - 60)
  // Hovering mode icons reveals clear explanatory tooltips.
  await button('실시간 3D').hover()
  await expect(dialog.getByRole('tooltip').filter({ hasText: '실시간 3D 1인칭 걷기' })).toBeVisible()
  await button('WebXR 헤드셋').hover()
  await expect(dialog.getByRole('tooltip').filter({ hasText: 'VR 헤드셋 모드 (WebXR)' })).toBeVisible()
  await map.getByRole('button', { name: '미니맵에서 주방 · 식당 이동', exact: true }).click()
  await expect(dialog.locator('.tourHeading strong')).toHaveText('주방')
  // A second request while the first panorama is still transitioning must not be dropped.
  await map.getByRole('button', { name: '미니맵에서 거실 이동', exact: true }).click()
  await expect(dialog.locator('.tourHeading strong')).toHaveText('거실', { timeout: 15000 })
  await ready()
  await page.mouse.move(612, 436)
  await page.mouse.wheel(0, 190)
  await button('이미지 관리').click()
  const upload = dialog.locator('input[type=file]')
  await upload.setInputFiles({ name: 'bad.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('bad') })
  await expect(dialog.getByRole('alert')).toBeVisible()
  await upload.setInputFiles(resolve('src/panoramas/living.jpg'))
  await expect(dialog.locator('.tourReview')).toBeVisible({ timeout: 12000 })
  await ready()
  await button('현재 시안으로 등록').click()
  await expect(dialog.locator('.tourHeading')).toContainText('등록 이미지')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(button('2D 평면')).toHaveClass(/activeMode/)
  await page.reload()
  await expect(page.locator('.status')).toHaveText('저장됨', { timeout: 20000 })
  await button('실사 VR').click()
  await expect(dialog.locator('.tourHeading')).toContainText('등록 이미지', { timeout: 15000 })
  await ready()
  await button('이미지 관리').click()
  await button('기본 이미지 복원').click()
  await expect(dialog.locator('.tourHeading')).toContainText('Blender')
  await ready()
  // Visit newly expanded rooms via instant 360° fallback capture
  await map.getByRole('button', { name: '촬영 지점 안방', exact: true }).click()
  await expect(dialog.locator('.tourHeading strong')).toHaveText('안방', { timeout: 15000 })
  await ready()
  await expect(dialog.locator('.tourHeading')).toContainText('실시간 360°')
  await map.getByRole('button', { name: '촬영 지점 공용 욕실', exact: true }).click()
  await expect(dialog.locator('.tourHeading strong')).toHaveText('공용 욕실', { timeout: 15000 })
  await ready()
  await map.getByRole('button', { name: '촬영 지점 거실', exact: true }).click()
  await expect(dialog.locator('.tourHeading strong')).toHaveText('거실', { timeout: 15000 })
  await ready()
  await button('실시간 3D').click()
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('.walkZoom')).toBeVisible()
  await button('VR 나가기').click()
  await expect(button('3D 공간')).toHaveClass(/activeMode/)
  expect(errors).toEqual([])
})

test('approved panorama survives a stale revision and a Blender reference render', async ({ page }) => {
  test.setTimeout(120000)
  const image = readFileSync(resolve('src/panoramas/living.jpg')).toString('base64')
  const baseDoc = JSON.parse(readFileSync(resolve('src/panoramas/base.json'), 'utf8')) as {
    revision: string
    cameras: { id: string; x: number; y: number; height: number; yaw: number; pitch: number; fov: number; links: string[] }[]
  }
  const livingCam = baseDoc.cameras.find((c) => c.id === 'living')!
  const plan = { w: 12500, d: 9000, rooms: [], parts: [] }
  let renders = 0
  await page.route('**/api/render-tour/artifacts', (route) => route.fulfill({ json: { ok: false, results: [] } }))
  await page.route('**/api/render-tour/status', (route) => route.fulfill({ json: { available: true, busy: false } }))
  await page.route('**/api/render-tour', (route) => {
    renders++
    return route.fulfill({
      json: {
        ok: true,
        results: [
          {
            id: 'living',
            width: 4096,
            dataUrl: 'data:image/jpeg;base64,' + image,
            capture: { revision: baseDoc.revision, camera: livingCam, plan },
          },
        ],
      },
    })
  })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first()
  const dialog = page.locator('.photoTour')
  const heading = dialog.locator('.tourHeading')
  const ready = () => expect(dialog.locator('.tourFrame')).toHaveAttribute('aria-busy', 'false', { timeout: 20000 })
  await button('실사 VR').click()
  await ready()
  await button('이미지 관리').click()
  await dialog.locator('input[type=file]').setInputFiles(resolve('src/panoramas/living.jpg'))
  await ready()
  await button('현재 시안으로 등록').click()
  await expect(heading).toContainText('등록 이미지 · 사용자 승인')
  await button('VR 나가기').click()

  // Simulate a previously approved photo whose layout revision is no longer current.
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('home-studio', 1)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('projects', 'readwrite')
        const req = tx.objectStore('projects').openCursor()
        req.onsuccess = () => {
          const cursor = req.result
          if (!cursor) return
          if (String(cursor.key).startsWith('studio-vr-v1:') && String(cursor.key).endsWith(':living') && cursor.value.current) {
            cursor.update({ ...cursor.value, current: { ...cursor.value.current, rev: 'obsolete-test-revision' } })
          }
          cursor.continue()
        }
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
        tx.onabort = () => reject(tx.error)
      })
    } finally { db.close() }
  })
  await page.reload()
  await expect(page.locator('.status')).toHaveText('저장됨', { timeout: 20000 })
  await button('실사 VR').click()
  await ready()
  await expect(heading).toContainText('등록 이미지 · 사용자 승인')
  await expect(heading).toContainText('갱신 필요')
  expect(renders).toBe(0)
  await button('이미지 관리').click()
  await button('현재 방 Blender 참고 렌더 (4K)').click()
  await expect(button('Blender 참고 이미지 검토')).toBeVisible({ timeout: 20000 })
  await expect(heading).toContainText('등록 이미지 · 사용자 승인')
  expect(renders).toBe(1)
  await button('Blender 참고 이미지 검토').click()
  await ready()
  await expect(heading).toContainText('검수 대기')
  await button('취소').click()
  await ready()
  await expect(heading).toContainText('등록 이미지 · 사용자 승인')
  await button('VR 나가기').click()
  await page.reload()
  await button('실사 VR').click()
  await ready()
  await expect(heading).toContainText('등록 이미지 · 사용자 승인')
  await button('이미지 관리').click()
  await expect(button('Blender 참고 이미지 검토')).toBeVisible()
  expect(renders).toBe(1)
})

test('custom layout loads pre-rendered Blender Cycles artifacts across rooms while preserving user approvals', async ({
  page,
}) => {
  test.setTimeout(120000)
  const livingB64 = readFileSync(resolve('src/panoramas/living.jpg')).toString('base64')
  const kitchenB64 = readFileSync(resolve('src/panoramas/kitchen.jpg')).toString('base64')
  const baseDoc = JSON.parse(readFileSync(resolve('src/panoramas/base.json'), 'utf8')) as {
    revision: string
    cameras: { id: string; x: number; y: number; height: number; yaw: number; pitch: number; fov: number; links: string[] }[]
  }
  const plan = { w: 12500, d: 9000, rooms: [], parts: [] }
  const camFor = (id: string) =>
    baseDoc.cameras.find((c) => c.id === id) ?? {
      id,
      x: 1650,
      y: 5735,
      height: 1600,
      yaw: -90,
      pitch: -9,
      fov: 74,
      links: ['living'],
    }
  await page.route('**/api/render-tour/artifacts', (route) =>
    route.fulfill({
      json: {
        ok: true,
        revision: 'custom-test-rev',
        results: [
          {
            id: 'living',
            width: 4096,
            dataUrl: 'data:image/jpeg;base64,' + kitchenB64,
            capture: { revision: 'custom-test-rev', camera: camFor('living'), plan },
          },
          {
            id: 'master',
            width: 4096,
            dataUrl: 'data:image/jpeg;base64,' + livingB64,
            capture: { revision: 'custom-test-rev', camera: camFor('master'), plan },
          },
          {
            id: 'bath',
            width: 4096,
            dataUrl: 'data:image/jpeg;base64,' + kitchenB64,
            capture: { revision: 'custom-test-rev', camera: camFor('bath'), plan },
          },
        ],
      },
    }),
  )

  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first()
  const dialog = page.locator('.photoTour')
  const heading = dialog.locator('.tourHeading')
  const ready = () =>
    expect(dialog.locator('.tourFrame')).toHaveAttribute('aria-busy', 'false', { timeout: 20000 })

  // Add a user furniture item via UI so rev !== base.revision
  await expect(page.locator('.status')).toHaveText('저장됨', { timeout: 20000 })
  await button('가구').click()
  await page.locator('.home-catalog button').first().click()
  await expect(page.locator('.status')).toHaveText('저장됨', { timeout: 20000 })

  await button('실사 VR').click()
  await ready()
  await expect(heading).toContainText('Blender Cycles ·')
  // Navigating to master bedroom uses the pre-rendered Blender Cycles artifact rather than temporary live 3D
  await dialog.locator('.photo-navigation-map').getByRole('button', { name: '촬영 지점 안방', exact: true }).click()
  await expect(heading.locator('strong')).toHaveText('안방', { timeout: 15000 })
  await ready()
  await expect(heading).toContainText('Blender Cycles ·')

  // User-approved panorama still takes strict precedence over pre-rendered artifacts
  await button('이미지 관리').click()
  await dialog.locator('input[type=file]').setInputFiles(resolve('src/panoramas/living.jpg'))
  await ready()
  await button('현재 시안으로 등록').click()
  await expect(heading).toContainText('등록 이미지 · 사용자 승인')
})
