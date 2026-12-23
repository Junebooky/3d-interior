import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { revision, tourShot } from '../src/tour-data.ts'
import { build } from '../src/architecture.ts'

test('decor placement queues an isolated 4K render and offers review in VR', async ({ page }) => {
  const calls: string[][] = []
  await page.route('**/api/render-tour/status', (r) =>
    r.fulfill({ json: { available: true, busy: false } }),
  )
  await page.route('**/api/render-tour/artifacts', (r) => r.fulfill({ json: { ok: false } }))
  await page.route('**/api/render-tour', (r) => {
    const { project, zones, height, quality, decorPreview } = r.request().postDataJSON()
    calls.push(zones)
    expect([height, quality, decorPreview]).toEqual([1600, '4k', true])
    expect(project.layouts[project.active].items.at(-1).kind).toBe('strelitzia')
    const { w, d, rooms, parts } = build(project.config, project.doorWidths, project.mirrored)
    return r.fulfill({
      json: {
        ok: true,
        results: [
          {
            id: 'living',
            width: 4096,
            dataUrl: 'data:image/jpeg;base64,' + readFileSync('src/panoramas/living.jpg', 'base64'),
            capture: {
              revision: revision(project),
              camera: tourShot(project, 'living'),
              plan: { w, d, rooms, parts },
            },
          },
        ],
      },
    })
  })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first()
  await button('2D 평면').click()
  await button('가구').click()
  await expect(page.locator('.decor-catalog button')).toHaveCount(24)
  await page.getByRole('searchbox', { name: '가구 검색' }).fill('식물')
  await expect(page.locator('.decor-catalog button')).toHaveCount(4)
  await page.locator('.decor-catalog button').filter({ hasText: '극락조' }).click()
  await button('실사 VR').click()
  await expect(page.locator('.tourHeading')).toContainText('Blender Cycles', { timeout: 35000 })
  await button('이미지 관리').click()
  await button('소품 반영본 검토 (4K)').click()
  await expect(page.locator('.tourReview')).toBeVisible({ timeout: 15000 })
  expect(calls).toEqual([['living']])
})
