import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { revision, tourShot } from '../src/tour-data.ts'
import { build } from '../src/architecture.ts'

test('decor placement queues isolated 4K renders for every angle in the room and offers review in VR', async ({ page }) => {
  const calls: string[] = []
  await page.route('**/api/render-tour/status', (r) =>
    r.fulfill({ json: { available: true, busy: false } }),
  )
  await page.route('**/api/render-tour/artifacts', (r) => r.fulfill({ json: { ok: false } }))
  await page.route('**/api/render-tour', (r) => {
    const { project, zones, height, quality, decorPreview } = r.request().postDataJSON()
    const st = zones[0]
    calls.push(st)
    expect([zones.length, height, quality, decorPreview]).toEqual([1, 1600, '4k', true])
    expect(project.layouts[project.active].items.at(-1).kind).toBe('strelitzia')
    const { w, d, rooms, parts } = build(project.config, project.doorWidths, project.mirrored)
    return r.fulfill({
      json: {
        ok: true,
        results: [
          {
            id: st,
            width: 4096,
            dataUrl: 'data:image/jpeg;base64,' + readFileSync('src/panoramas/living.jpg', 'base64'),
            capture: {
              revision: revision(project),
              camera: tourShot(project, st),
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
  // Staged outside first -> drag/move into living room center so all living/open-plan angles render.
  const cx = page.getByLabel('중심 X', { exact: true })
  const cy = page.getByLabel('중심 Y', { exact: true })
  await cx.fill('5250')
  await cx.press('Enter')
  await cy.fill('6000')
  await cy.press('Enter')
  await expect.poll(() => calls.length, { timeout: 25000 }).toBeGreaterThanOrEqual(5)
  expect(calls[0]).toBe('living')
  for (const angle of ['living-window', 'living-entry', 'living-left', 'living-right']) {
    expect(calls).toContain(angle)
  }
  await button('실사 VR').click()
  await expect(page.locator('.tourHeading')).toContainText('Blender Cycles', { timeout: 35000 })
  await button('이미지 관리').click()
  await button('소품 반영본 검토 (4K)').click()
  await expect(page.locator('.tourReview')).toBeVisible({ timeout: 15000 })
})
