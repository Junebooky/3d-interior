import { test, expect } from '@playwright/test'
test('fine viewpoints keep the base photo, use current XYZ, and persist separately', async ({
  page: p,
}) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/api/render-tour/status', (r) => r.fulfill({ json: { available: true } }))
  await p.route('**/api/render-tour/artifacts', (r) => r.fulfill({ json: { ok: false } }))
  await p.route('**/api/render-tour', (r) => r.fulfill({ status: 500, json: { error: 'test offline' } }))
  await p.goto('/')
  const btn = (name: string) => p.getByRole('button', { name, exact: true }).first()
  await expect(p.locator('.status')).toHaveText('저장됨')
  await btn('실사 VR').click()
  const ready = () =>
    expect(p.locator('.tourFrame')).toHaveAttribute('aria-busy', 'false', { timeout: 60000 })
  await ready()
  const map = p.locator('.photo-navigation-map')
  for (const label of ['촬영 지점 거실 · 왼쪽 끝', '촬영 지점 거실 · 오른쪽 끝']) {
    await map.getByRole('button', { name: label, exact: true }).click()
    await expect(p.locator('.tourHeading strong')).toHaveText('거실')
    await btn('새 시점 닫기').click()
  }
  await map.getByRole('button', { name: '시점 추가', exact: true }).click()
  await btn('5 cm').click()
  await btn('오른쪽으로 이동').click()
  await expect(p.locator('.tourPinCard')).toContainText('X 4600')
  await btn('이 위치 저장').click()
  const post = p.waitForRequest((r) => r.url().endsWith('/api/render-tour') && r.method() === 'POST')
  await btn('Blender 실사 렌더 · 4K').click()
  const body = (await post).postDataJSON()
  expect(body.zones).toEqual(['living-pin-1'])
  expect(body.project.layouts[0].vrPins[0]).toEqual({ x: 4600, y: 4650, room: 'living' })
  expect(body.quality).toBe('4k')
  await expect(p.locator('.tourPinCard')).toContainText('test offline')
  await btn('임시 3D로 위치 확인').click()
  await ready()
  await expect(p.locator('.photo-navigation-map .map-pose')).toHaveAttribute('data-x', '4600')
  await map.getByRole('button', { name: '미니맵에서 거실 이동', exact: true }).click()
  await ready()
  await expect(p.locator('.photo-navigation-map .map-pose')).toHaveAttribute('data-x', '4550')
  await btn('VR 나가기').click()
  await expect(p.locator('.status')).toHaveText('저장됨')
  await p.reload()
  await btn('실사 VR').click()
  await ready()
  await expect(map.getByRole('button', { name: '촬영 지점 거실 · 내 시점 1', exact: true })).toBeVisible()
  expect(errors).toEqual([])
})

import { readFileSync } from 'node:fs'
import { tourShot, revision } from '../src/tour-data.ts'
import { build } from '../src/architecture.ts'

test('mobile side render is isolated from the default shot and survives reload', async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.route('**/api/render-tour/status', (r) => r.fulfill({ json: { available: true } }))
  await p.route('**/api/render-tour/artifacts', (r) => r.fulfill({ json: { ok: false } }))
  await p.route('**/api/render-tour', (r) => {
    const { project, zones } = r.request().postDataJSON()
    expect(zones).toEqual(['living-right'])
    const camera = tourShot(project, 'living-right')
    const dataUrl =
      'data:image/jpeg;base64,' + readFileSync('src/panoramas/kitchen.jpg').toString('base64')
    const { w, d, rooms, parts } = build(project.config, project.doorWidths, project.mirrored)
    return r.fulfill({
      json: {
        ok: true,
        results: [
          {
            id: camera.id,
            dataUrl,
            width: 4096,
            capture: { camera, revision: revision(project), plan: { w, d, rooms, parts } },
          },
        ],
      },
    })
  })
  const button = (name: string) => p.getByRole('button', { name, exact: true }).first()
  const ready = () =>
    expect(p.locator('.tourFrame')).toHaveAttribute('aria-busy', 'false', { timeout: 45000 })
  await p.goto('/')
  await expect(p.locator('.status')).toHaveText('저장됨')
  await button('실사 VR').click()
  await ready()
  const map = p.locator('.photo-navigation-map')
  await map.getByRole('button', { name: '미니맵 펼치기', exact: true }).click()
  await p.screenshot({ path: 'test-results/vr-mobile.png' })
  await map.getByRole('button', { name: '촬영 지점 거실 · 오른쪽 끝', exact: true }).click({ timeout: 12000 })
  await button('Blender 실사 렌더 · 4K').click()
  await expect(p.locator('.tourHeading strong')).toHaveText('거실 · 오른쪽 끝', { timeout: 25000 })
  await ready()
  await expect(p.locator('.tourHeading')).toContainText('Blender Cycles')
  await p.reload()
  await button('실사 VR').click()
  await ready()
  await expect(p.locator('.tourHeading strong')).toHaveText('거실')
  await map.getByRole('button', { name: '미니맵 펼치기', exact: true }).click()
  await map.getByRole('button', { name: '촬영 지점 거실 · 오른쪽 끝', exact: true }).click({ timeout: 12000 })
  await ready()
  await expect(p.locator('.tourHeading strong')).toHaveText('거실 · 오른쪽 끝')
})
