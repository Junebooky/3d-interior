import { test, expect, type Page, chromium } from '@playwright/test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).first()
async function enter(p: Page, label: string, value: string) {
  const input = p.getByLabel(label, { exact: true })
  await input.fill(value)
  await input.press('Enter')
}
async function ready(p: Page) {
  await expect(p.locator('.status')).toHaveText('저장됨')
  await expect(p.locator('canvas')).toHaveCount(2)
}
async function frame(p: Page) {
  await p.evaluate(
    () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(true)))),
  )
}
test('catalog drop, move, edit width, history, collision, calibrate, compare, export and restore', async ({
  page: p,
}) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  await ready(p)
  await p.screenshot({ path: 'test-results/empty.png' })
  await button(p, '2D 평면').click()
  await button(p, '가구').click()
  await frame(p)
  const stage = p.locator('.viewport')
  const b = (await stage.boundingBox())!
  await p
    .locator('.catalog button')
    .first()
    .dragTo(stage, { targetPosition: { x: b.width * 0.445, y: b.height * 0.665 } })
  await expect(p.getByLabel('가로')).toHaveValue('2800')
  const original = Number(await p.getByLabel('중심 Y').inputValue())
  await p.mouse.move(b.width * 0.445, b.y + b.height * 0.665)
  await p.mouse.down()
  await p.mouse.move(b.width * 0.445, b.y + b.height * 0.665 + 29, { steps: 3 })
  await p.mouse.up()
  expect(Number(await p.getByLabel('중심 Y').inputValue())).toBeGreaterThan(original + 100)
  await enter(p, '가로', '2950')
  await button(p, '실행 취소').click()
  await expect(p.getByLabel('가로')).toHaveValue('2800')
  await button(p, '다시 실행').click()
  await expect(p.getByLabel('가로')).toHaveValue('2950')
  await enter(p, '중심 X', '5250')
  await enter(p, '중심 Y', '6320')
  await expect(p.locator('.gaps b').first()).toHaveText('315')
  await button(p, '복제').click()
  await enter(p, '회전 °', '37')
  await expect(p.locator('.result')).toContainText('겹침')
  await button(p, '삭제').click()
  await button(p, '치수').click()
  await enter(p, '거실 안쪽', '3700')
  await button(p, '치수 적용').click()
  await button(p, '우리 집').click()
  await p.locator('aside button').filter({ hasText: '패브릭 소파' }).first().click()
  await expect(p.locator('.gaps b').nth(1)).toHaveText('435')
  await button(p, '3D 공간').click()
  await p.screenshot({ path: 'test-results/furniture.png' })
  await button(p, '비교').click()
  await expect(p.locator('.pair article')).toHaveCount(2)
  await button(p, '이 시안 열기').first().click()
  await button(p, '저장').click()
  const download = p.waitForEvent('download')
  await button(p, '모든 시안 내보내기').click()
  const file = await (await download).path()
  await button(p, '우리 집').click()
  await p.locator('button.card').nth(1).click()
  await expect(p.locator('.variants')).toContainText('시안 B')
  await button(p, '저장').click()
  await p.locator('input[type=file]').setInputFiles(file)
  await expect(p.locator('.variants')).toContainText('시안 A')
  expect(errors).toEqual([])
})
test('two point measurement, style, doors and walk', async ({ page: p }) => {
  await p.goto('/')
  await ready(p)
  await button(p, '측정').click()
  await frame(p)
  await p.mouse.click(550, 540)
  await p.mouse.click(750, 540)
  const scale = Math.max((14.1 * 1360) / 1195, (10.48 * 1360) / (834 - 165))
  const mm = parseInt((await p.locator('.measure').innerText()).replaceAll(',', ''))
  expect(Math.abs(mm - Math.round((200 * scale * 1000) / 1360))).toBeLessThanOrEqual(1)
  await button(p, '가구').click()
  await p.locator('.catalog button').nth(4).click()
  await enter(p, '중심 X', '10330')
  await enter(p, '중심 Y', '5150')
  await expect(p.locator('.result')).toContainText('출입문 열림 간섭')
  await button(p, '마감').click()
  await button(p, '모던 프리미엄').click()
  await expect(p.getByLabel('벽지')).toHaveValue('#dadada')
  await button(p, '1인칭').click()
  await frame(p)
  const prev = await p.locator('.viewport canvas').first().screenshot()
  await p.keyboard.press('w')
  await frame(p)
  const next = await p.locator('.viewport canvas').first().screenshot()
  expect(next.equals(prev)).toBe(false)
})
test('reopen actual Chromium profile on an offline, single HTML export', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-profile-'))
  try {
    for (const first of [true, false]) {
      const context = await chromium.launchPersistentContext(dir, {
        executablePath: process.env.CHROME_PATH,
        args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
        offline: true,
      })
      try {
        const p = await context.newPage()
        await p.goto(pathToFileURL(resolve('dist/index.html')).href)
        await ready(p)
        if (first) {
          await button(p, '가구').click()
          await p.locator('.catalog button').first().click()
          await enter(p, '가로', '3120')
          await expect(p.locator('.status')).toHaveText('저장됨')
        } else {
          await button(p, '우리 집').click()
          await expect(p.locator('aside')).toContainText('3120 × 950')
        }
      } finally {
        await context.close()
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
test('3D drag and a self-contained furniture model in a comparison', async ({ page: p }) => {
  await p.goto('/')
  await ready(p)
  await button(p, '가구').click()
  await p.locator('.catalog button').first().click()
  await frame(p)
  const m = p.locator('.viewport')
  const b = (await m.boundingBox())!
  const x = b.x + b.width * 0.48,
    y = b.y + b.height * 0.64
  const input = p.getByLabel('중심 X')
  const start = Number(await input.inputValue())
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + 53, y + 5, { steps: 3 })
  await p.mouse.up()
  await expect(input).not.toHaveValue(String(start), { timeout: 3000 })
  await p.locator('details summary').click()
  const data = Buffer.from(new Float32Array([0, 0, 0, 1, 1, 0, 0, 0, 1]).buffer)
  const gltf = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    buffers: [
      {
        uri: 'data:application/octet-stream;base64,' + data.toString('base64'),
        byteLength: data.length,
      },
    ],
    bufferViews: [{ buffer: 0, byteLength: data.length }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 1] },
    ],
  }
  await p.locator('input[accept=".glb,.gltf"]').setInputFiles({
    name: 'model.gltf',
    mimeType: 'model/gltf+json',
    buffer: Buffer.from(JSON.stringify(gltf)),
  })
  await expect(button(p, '기본 모델 복원')).toBeVisible()
  await button(p, '비교').click()
  await expect(p.locator('.pair img')).toHaveCount(2)
})
test('left master is default, toggle reflects furniture in every layout and persists after reload', async ({
  page: p,
}) => {
  await p.goto('/')
  await ready(p)
  await button(p, '가구').click()
  await p.locator('.catalog button').nth(2).click()
  await expect(p.getByLabel('중심 X')).toHaveValue('1850')
  await expect(p.locator('aside')).toContainText('안방')
  await button(p, '2D 평면').click()
  await button(p, '공간').click()
  const toggle = button(p, '좌우 뒤집기')
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await ready(p)
  await p.reload()
  await ready(p)
  await button(p, '우리 집').click()
  await p.locator('aside button').filter({ hasText: '퀸 침대' }).click()
  await expect(p.getByLabel('중심 X')).toHaveValue('10650')
  await expect(p.getByLabel('회전 °')).toHaveValue('90')
  await button(p, '공간').click()
  await toggle.click()
  await button(p, '실행 취소').click()
  await button(p, '공간').click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await button(p, '다시 실행').click()
  await button(p, '공간').click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
})

test('walk wheel down zooms in, up zooms out, with limits and reset', async ({ page: p }) => {
  await p.goto('/')
  await ready(p)
  await button(p, '1인칭').click()
  const stage = p.locator('.viewport'),
    output = p.locator('.walkZoom')
  await expect(output).toHaveText('100%')
  await stage.hover()
  const capture = () => stage.locator('canvas').first().screenshot()
  const before = await capture()
  await p.mouse.wheel(0, 200)
  await expect(output).toHaveText('130%')
  expect((await capture()).equals(before)).toBe(false)
  await p.mouse.wheel(0, -200)
  await expect(output).toHaveText('100%')
  await p.mouse.wheel(0, -1500)
  await expect(output).toHaveText('60%')
  await p.mouse.wheel(0, 2500)
  await expect(output).toHaveText('300%')
  await button(p, '시점 초기화').click()
  await expect(output).toHaveText('100%')
  await button(p, '확대').click()
  await expect(output).toHaveText('120%')
  await button(p, '축소').click()
  await expect(output).toHaveText('100%')
  await p.screenshot({ path: 'test-results/wheel.png' })
})
test('detail groups and fridge comparison on mirrored 56A', async ({ page: p }) => {
  await p.goto('/')
  await ready(p)
  await button(p, '치수').click()
  await expect(p.getByLabel('안방 안쪽')).toHaveValue('3350')
  for (const [group, mm, index] of [
    ['거실', '3,530', 1],
    ['안방 · 드레스룸', '2,650', 2],
    ['침실 · 발코니', '2,250', 3],
    ['주방 · 욕실', '1,540', 4],
  ] as const) {
    await p.locator('.detailGroups button').filter({ hasText: group }).click()
    await expect(p.locator('.dimensionList')).toContainText(mm)
    await frame(p)
    await p.screenshot({ path: 'test-results/detail' + index + '.png' })
  }
  await button(p, '가구').click()
  await p.locator('.catalog button').nth(1).click()
  await expect(p.locator('.dimensionList')).toContainText('60 돌출')
  await enter(p, '높이', '1981')
  await expect(p.locator('.result')).toContainText('냉장고장 높이 부족')
})
