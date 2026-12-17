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
  await p.locator('.catalog button').filter({ hasText: '의자' }).click()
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
  await p.locator('.catalog button').filter({ hasText: '퀸 침대' }).click()
  await expect(p.getByLabel('중심 X')).toHaveValue('1850')
  await expect(p.locator('aside')).toContainText('안방')
  await button(p, '2D 평면').click()
  await button(p, '공간').click()
  await button(p, '보기 설정').click()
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
  await button(p, '보기 설정').click()
  await toggle.click()
  await button(p, '실행 취소').click()
  await button(p, '공간').click()
  await button(p, '보기 설정').click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await button(p, '다시 실행').click()
  await button(p, '공간').click()
  await button(p, '보기 설정').click()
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
  await p.locator('.catalog button').filter({ hasText: '냉장고' }).click()
  await expect(p.locator('.dimensionList')).toContainText('60 돌출')
  await enter(p, '높이', '1981')
  await expect(p.locator('.result')).toContainText('냉장고장 높이 부족')
})
test('home furniture catalog options and Meta+drag panning in 3D and 2D', async ({ page: p }) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  await ready(p)
  await expect(p.locator('.warnings')).toHaveCount(0)
  await button(p, '우리 집').click()
  await expect(p.locator('aside')).toContainText('우리집 냉장고')
  await expect(p.locator('aside')).toContainText('우리집 3단 분리수거함')
  await expect(p.locator('aside')).toContainText('우리집 세탁기·건조기')
  await p.locator('aside button').filter({ hasText: '우리집 3단 분리수거함' }).click()
  await expect(p.getByLabel('제품명')).toHaveValue('우리집 3단 분리수거함')
  await button(p, '가구').click()
  const homeButtons = p.locator('.home-catalog button')
  await expect(homeButtons).toHaveCount(19)
  await expect(p.locator('.home-catalog button svg.home-icon')).toHaveCount(19)
  for (const label of [
    '우리집 옷장 1',
    '우리집 옷장 2',
    '우리집 소파',
    '우리집 냉장고',
    '우리집 3단 분리수거함',
    '우리집 침대',
    '우리집 게이밍 책상',
    '우리집 게이밍 모니터',
    '우리집 세탁기·건조기',
    '우리집 공기청정기',
    '우리집 식기세척기',
    '우리집 벽걸이 TV',
    '우리집 TV 수납장',
    '우리집 스피커',
    '우리집 장식장',
    '우리집 미니 냉장고',
    '우리집 리프트업 테이블',
    '우리집 우산꽂이',
    '우리집 간접조명등',
  ]) {
    await expect(homeButtons.filter({ hasText: label })).toHaveCount(1)
  }
  await homeButtons.filter({ hasText: '우리집 냉장고' }).click()
  await expect(p.locator('.dimensionList')).toContainText('냉장고장과 제품 비교')
  await expect(p.locator('.dimensionList')).toContainText('127 여유')
  await button(p, '가구').click()
  await homeButtons.filter({ hasText: '우리집 소파' }).click()
  const sofaX = await p.getByLabel('중심 X').inputValue()
  const sofaY = await p.getByLabel('중심 Y').inputValue()
  const stage = p.locator('.viewport')
  const b = (await stage.boundingBox())!
  await frame(p)
  await expect(stage).not.toHaveClass(/\bpan\b/)
  await p.keyboard.down('Meta')
  await expect(stage).toHaveClass(/\bpan\b/)
  const before3d = await stage.locator('canvas').first().screenshot()
  await p.mouse.move(b.x + b.width * 0.48, b.y + b.height * 0.64)
  await p.mouse.down()
  await p.mouse.move(b.x + b.width * 0.48 + 70, b.y + b.height * 0.64 + 40, { steps: 4 })
  await p.mouse.up()
  await p.keyboard.up('Meta')
  await expect(stage).not.toHaveClass(/\bpan\b/)
  await frame(p)
  const after3d = await stage.locator('canvas').first().screenshot()
  expect(after3d.equals(before3d)).toBe(false)
  await expect(p.getByLabel('중심 X')).toHaveValue(sofaX)
  await expect(p.getByLabel('중심 Y')).toHaveValue(sofaY)
  await button(p, '2D 평면').click()
  await frame(p)
  const beforeNoMeta2d = await stage.locator('canvas').first().screenshot()
  await p.mouse.move(b.x + 80, b.y + 80)
  await p.mouse.down()
  await p.mouse.move(b.x + 150, b.y + 130, { steps: 3 })
  await p.mouse.up()
  await frame(p)
  expect((await stage.locator('canvas').first().screenshot()).equals(beforeNoMeta2d)).toBe(true)
  const before2d = await stage.locator('canvas').first().screenshot()
  await p.keyboard.down('Meta')
  await p.mouse.move(b.x + b.width * 0.445, b.y + b.height * 0.665)
  await p.mouse.down()
  await p.mouse.move(b.x + b.width * 0.445 + 65, b.y + b.height * 0.665 + 45, { steps: 4 })
  await p.mouse.up()
  await p.keyboard.up('Meta')
  await expect(stage).not.toHaveClass(/\bpan\b/)
  await frame(p)
  const after2d = await stage.locator('canvas').first().screenshot()
  expect(after2d.equals(before2d)).toBe(false)
  await expect(p.getByLabel('중심 X')).toHaveValue(sofaX)
  await expect(p.getByLabel('중심 Y')).toHaveValue(sofaY)
  expect(errors).toEqual([])
})
test('full-height default walls, real wardrobe sizes, and clickable built-in fixtures & glass walls', async ({
  page: p,
}) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  await ready(p)
  await button(p, '공간').click()
  await button(p, '보기 설정').click()
  await expect(button(p, '전체')).toHaveClass(/on/)
  await button(p, '가구').click()
  await expect(p.locator('.home-catalog')).toContainText('1670 × 550')
  await expect(p.locator('.home-catalog')).toContainText('3300 × 650')
  await p.locator('.home-catalog button').filter({ hasText: '우리집 옷장 2' }).click()
  await expect(p.getByLabel('높이')).toHaveValue('2150')
  await button(p, '공간').click()
  await button(p, '공간 편집').click()
  await p.locator('aside button').filter({ hasText: '드레스룸 화장대' }).click()
  await expect(p.getByLabel('색상')).toHaveValue('#ffffff')
  await button(p, '공간').click()
  await button(p, '공간 편집').click()
  await p.locator('aside button').filter({ hasText: '공용 욕실 변기' }).click()
  await expect(p.locator('aside h2')).toHaveText('기존 요소 편집')
  await enter(p, '가로', '480')
  await button(p, '숨기기').click()
  await expect(button(p, '다시 표시')).toBeVisible()
  await button(p, '원래대로').click()
  await expect(p.getByLabel('가로')).toHaveValue('400')
  await button(p, '공간').click()
  await button(p, '공간 편집').click()
  await p.locator('aside button').filter({ hasText: '침실 유리벽' }).click()
  await button(p, '일반 벽').click()
  await expect(button(p, '일반 벽')).toHaveClass(/on/)
  await button(p, '철거 · 개방').click()
  await expect(p.locator('aside')).toContainText('철거 · 개방 상태예요')
  await ready(p)
  await button(p, '2D 평면').click()
  await frame(p)
  const box = (await p.locator('.viewport').boundingBox())!
  const scale = Math.max((14.2 * box.width) / 1195, (10.36 * box.width) / (box.height - 165))
  const toScreen = (mmX: number, mmY: number) => ({
    x: box.x + box.width / 2 + ((mmX / 1000 - 6.3) / scale) * box.width,
    y: box.y + box.height / 2 + ((mmY / 1000 - 4.44) / scale) * box.width,
  })
  const island = toScreen(4650, 2100)
  await p.mouse.click(island.x, island.y)
  await expect(p.locator('aside h2')).toHaveText('기존 요소 편집')
  await expect(p.getByLabel('이름')).toHaveValue('주방 아일랜드')
  await p.reload()
  await ready(p)
  await button(p, '공간').click()
  await button(p, '공간 편집').click()
  await expect(p.locator('aside button').filter({ hasText: '침실 유리벽' })).toContainText('철거 · 개방')
  expect(errors).toEqual([])
})
test('kitchen bay curtain rolls from cabinet and doors click open/close with furniture collision detection', async ({
  page: p,
}) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  await ready(p)
  const stage = p.locator('.viewport')
  await button(p, '공간').click()
  await button(p, '공간 편집').click()
  const beforeCurtain = await stage.locator('canvas').first().screenshot()
  await button(p, '분리수거함 가림막 올리기').click()
  await expect(p.locator('.toast')).toContainText('분리수거장 가림막을 올렸어요.')
  await expect(button(p, '분리수거함 가림막 내리기')).toBeVisible()
  await p.waitForTimeout(500)
  await frame(p)
  const afterCurtain = await stage.locator('canvas').first().screenshot()
  expect(afterCurtain.equals(beforeCurtain)).toBe(false)
  await button(p, '분리수거함 가림막 내리기').click()
  await expect(p.locator('.toast')).toContainText('분리수거장 가림막을 내렸어요.')

  await button(p, '2D 평면').click()
  await frame(p)
  const box = (await stage.boundingBox())!
  const scale = Math.max((14.2 * box.width) / 1195, (10.36 * box.width) / (box.height - 165))
  const toScreen = (mmX: number, mmY: number) => ({
    x: box.x + box.width / 2 + ((mmX / 1000 - 6.3) / scale) * box.width,
    y: box.y + box.height / 2 + ((mmY / 1000 - 4.44) / scale) * box.width,
  })
  const doorSpot = toScreen(9920, 5280)
  const beforeDoor = await stage.locator('canvas').first().screenshot()
  await p.mouse.click(doorSpot.x, doorSpot.y)
  await expect(p.locator('.toast')).toContainText('침실 1 문 닫힘 · 간섭 없음')
  await p.waitForTimeout(450)
  await frame(p)
  const afterDoor = await stage.locator('canvas').first().screenshot()
  expect(afterDoor.equals(beforeDoor)).toBe(false)

  await button(p, '가구').click()
  await p.locator('.catalog button').filter({ hasText: '의자' }).first().click()
  await enter(p, '중심 X', '10180')
  await enter(p, '중심 Y', '5240')
  await button(p, '공간').click()
  await button(p, '공간 편집').click()
  const bedDoorBtn = p.locator('aside button').filter({ hasText: '침실 1 문' })
  await expect(bedDoorBtn).toContainText('충돌 (의자)')
  await bedDoorBtn.click()
  await expect(p.locator('.toast')).toContainText('부딪혀요')
  expect(errors).toEqual([])
})
test('living room TV set fits cleanly and floating elevation controls raise dishwasher onto kitchen counter', async ({
  page: p,
}) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  await ready(p)
  await button(p, '가구').click()
  await p.locator('.home-catalog button').filter({ hasText: '우리집 TV 수납장' }).click()
  await expect(p.locator('.result')).toContainText('모델상 간섭 없음')
  await button(p, '가구').click()
  await p.locator('.home-catalog button').filter({ hasText: '우리집 벽걸이 TV' }).click()
  await expect(p.getByLabel('바닥 거리')).toHaveValue('920')
  await expect(p.locator('.result')).toContainText('모델상 간섭 없음')
  await button(p, '가구').click()
  await p.locator('.home-catalog button').filter({ hasText: '우리집 스피커' }).click()
  await expect(p.getByLabel('바닥 거리')).toHaveValue('340')
  await expect(p.locator('.result')).toContainText('모델상 간섭 없음')
  await expect(p.locator('.warnings')).toHaveCount(0)

  await button(p, '가구').click()
  await p.locator('.home-catalog button').filter({ hasText: '우리집 식기세척기' }).click()
  await enter(p, '중심 X', '4230')
  await enter(p, '중심 Y', '2190')
  await frame(p)
  const elevate = p.locator('.elevate')
  await expect(elevate).toBeVisible()
  await expect(elevate.locator('.elevateVal')).toHaveText('0 mm')
  await p.getByRole('button', { name: '위로 올리기', exact: true }).click()
  await expect(p.getByLabel('바닥 거리')).toHaveValue('100')
  await expect(elevate.locator('.elevateVal')).toHaveText('100 mm')
  await p.getByRole('button', { name: '아래로 내리기', exact: true }).click()
  await expect(p.getByLabel('바닥 거리')).toHaveValue('0')
  await elevate.locator('.elevateSnap').click()
  await expect(p.getByLabel('바닥 거리')).toHaveValue('880')
  await expect(p.locator('.result')).toContainText('모델상 간섭 없음')
  expect(errors).toEqual([])
})
test('display shelf, always-on-top room labels, and entry shoe cabinet + pantry shelving', async ({
  page: p,
}) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  await ready(p)
  await button(p, '가구').click()
  await p.locator('.home-catalog button').filter({ hasText: '우리집 장식장' }).click()
  await expect(p.getByLabel('높이')).toHaveValue('1250')
  await expect(p.locator('.result')).toContainText('모델상 간섭 없음')

  await button(p, '가구').click()
  await p.locator('.home-catalog button').filter({ hasText: '우리집 침대' }).click()
  await enter(p, '중심 X', '11150')
  await enter(p, '중심 Y', '6475')
  await button(p, '2D 평면').click()
  await button(p, '공간').click()
  await button(p, '공간 편집').click()
  await expect(p.locator('aside')).toContainText('현관 신발장')
  await expect(p.locator('aside')).toContainText('현관 팬트리 상단 수납장')
  await expect(p.locator('aside')).toContainText('현관 팬트리 측면 수납장')
  await expect(p.locator('aside')).toContainText('침구 팬트리 상단 선반')
  await expect(p.locator('aside')).toContainText('드레스룸 팬트리 상단 선반')
  await frame(p)
  const overlayOn = await p.locator('.viewport canvas.overlay').screenshot()
  await button(p, '보기 설정').click()
  await p.getByLabel('공간 이름').uncheck()
  await frame(p)
  const overlayOff = await p.locator('.viewport canvas.overlay').screenshot()
  expect(overlayOn.equals(overlayOff)).toBe(false)
  expect(errors).toEqual([])
})
test('floating left/right/rotate toolbar and click-to-open mini fridge & BESPOKE fridge doors', async ({
  page: p,
}) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  await ready(p)
  await button(p, '가구').click()
  await p.locator('.home-catalog button').filter({ hasText: '우리집 미니 냉장고' }).click()
  await expect(p.getByLabel('가로')).toHaveValue('480')
  const startX = Number(await p.getByLabel('중심 X').inputValue())
  await p.getByRole('button', { name: '오른쪽으로 이동', exact: true }).click()
  await expect(p.getByLabel('중심 X')).toHaveValue(String(startX + 100))
  await p.getByRole('button', { name: '왼쪽으로 이동', exact: true }).click()
  await expect(p.getByLabel('중심 X')).toHaveValue(String(startX))
  await p.getByRole('button', { name: '90도 회전', exact: true }).click()
  await expect(p.getByLabel('회전 °')).toHaveValue('-90')

  const stage = p.locator('.viewport canvas').first()
  await frame(p)
  const beforeMini = await stage.screenshot()
  await button(p, '냉장고 문 열기').click()
  await expect(button(p, '냉장고 문 닫기')).toBeVisible()
  await p.waitForTimeout(500)
  await frame(p)
  expect((await stage.screenshot()).equals(beforeMini)).toBe(false)

  await button(p, '우리 집').click()
  await p.locator('aside button').filter({ hasText: '우리집 냉장고' }).click()
  await frame(p)
  const beforeMain = await stage.screenshot()
  await button(p, '냉장고 문 열기').click()
  await expect(button(p, '냉장고 문 닫기')).toBeVisible()
  await p.waitForTimeout(500)
  await frame(p)
  expect((await stage.screenshot()).equals(beforeMain)).toBe(false)
  expect(errors).toEqual([])
})
test('lift-up sofa table, movable umbrella stand, washer door open angle, and Sims resident in/out', async ({
  page: p,
}) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  await ready(p)
  const stage = p.locator('.viewport canvas').first()

  // 1) Lift-up table
  await button(p, '가구').click()
  await p.locator('.home-catalog button').filter({ hasText: '우리집 리프트업 테이블' }).click()
  await expect(p.getByLabel('가로')).toHaveValue('1200')
  await expect(p.getByLabel('깊이', { exact: true })).toHaveValue('540')
  await expect(p.getByLabel('높이')).toHaveValue('372')
  await frame(p)
  const beforeLift = await stage.screenshot()
  await button(p, '상판 올리기').click()
  await expect(button(p, '상판 내리기')).toBeVisible()
  await p.waitForTimeout(500)
  await frame(p)
  expect((await stage.screenshot()).equals(beforeLift)).toBe(false)

  // 2) Independently movable umbrella stand
  await button(p, '우리 집').click()
  await p.locator('aside button').filter({ hasText: '우리집 우산꽂이' }).click()
  const umbX = Number(await p.getByLabel('중심 X').inputValue())
  await p.getByRole('button', { name: '오른쪽으로 이동', exact: true }).click()
  await expect(p.getByLabel('중심 X')).toHaveValue(String(umbX + 100))

  // 3) Washer/dryer door opens with calculated clearance angle
  await button(p, '우리 집').click()
  await p.locator('aside button').filter({ hasText: '우리집 세탁기·건조기' }).click()
  await frame(p)
  const beforeWasher = await stage.screenshot()
  await button(p, '세탁기·건조기 문 열기').click()
  await expect(p.locator('.toast')).toContainText('°')
  await expect(button(p, '세탁기·건조기 문 닫기')).toBeVisible()
  await p.waitForTimeout(500)
  await frame(p)
  expect((await stage.screenshot()).equals(beforeWasher)).toBe(false)

  // 4) Wardrobe 2 sliding doors open to reveal clothes inside
  await button(p, '가구').click()
  await p.locator('.home-catalog button').filter({ hasText: '우리집 옷장 2' }).click()
  await frame(p)
  // The left bedroom wardrobe faces +X. Rotate away from its solid rear panel.
  const viewport = (await stage.boundingBox())!
  await p.mouse.move(viewport.x + viewport.width - 55, viewport.y + viewport.height - 125)
  await p.mouse.down()
  await p.mouse.move(viewport.x + viewport.width - 310, viewport.y + viewport.height - 125, {steps: 4})
  await p.mouse.up()
  await frame(p)
  const beforeWardrobe = await stage.screenshot()
  await button(p, '옷장 문 열기').click()
  await expect(button(p, '옷장 문 닫기')).toBeVisible()
  await p.waitForTimeout(500)
  await frame(p)
  expect((await stage.screenshot()).equals(beforeWardrobe)).toBe(false)

  // 5) Indirect living-room floor lamp toggles main ceiling/sun light down and warms room
  await button(p, '우리 집').click()
  await p.locator('aside button').filter({ hasText: '우리집 간접조명등' }).click()
  await frame(p)
  const beforeLamp = await stage.screenshot()
  await button(p, '간접조명 켜기').click()
  await expect(button(p, '간접조명 끄기')).toBeVisible()
  await p.waitForTimeout(500)
  await frame(p)
  expect((await stage.screenshot()).equals(beforeLamp)).toBe(false)
  await button(p, '간접조명 끄기').click()
  await expect(button(p, '간접조명 켜기')).toBeVisible()

  // 6) First-person walk mode glides past lift-up table / sofa instead of blocking on furniture
  await button(p, '1인칭').click()
  await frame(p)
  const beforeWalk = await stage.screenshot()
  await p.keyboard.press('w')
  await frame(p)
  expect((await stage.screenshot()).equals(beforeWalk)).toBe(false)
  await button(p, '3D 공간').click()

  // 7) Speaker plays I-found-love.mp4 with LED & wave animation
  await button(p, '가구').click()
  await p.locator('.home-catalog button').filter({ hasText: '우리집 스피커' }).click()
  await frame(p)
  await button(p, '음악 재생').click()
  await expect(p.locator('.toast')).toContainText('I-found-love')
  await expect(button(p, '음악 정지')).toBeVisible()
  await button(p, '음악 정지').click()
  await expect(button(p, '음악 재생')).toBeVisible()

  // 8) Residents toggle in/out with bed newborn baby (default OFF)
  await button(p, '가구').click()
  await p.locator('.home-catalog button').filter({ hasText: '우리집 침대' }).click()
  await expect(button(p, '캐릭터 입장')).toBeVisible()
  await frame(p)
  const beforeRes = await stage.screenshot()
  await button(p, '캐릭터 입장').click()
  await expect(button(p, '캐릭터 퇴장')).toBeVisible()
  await p.waitForTimeout(450)
  await frame(p)
  expect((await stage.screenshot()).equals(beforeRes)).toBe(false)
  await button(p, '캐릭터 퇴장').click()
  await expect(button(p, '캐릭터 입장')).toBeVisible()
  expect(errors).toEqual([])
})
test('photoreal wallpaper & bathroom interior editor and live VR 360 mode work end-to-end', async ({
  page: p,
}) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  await ready(p)
  const stage = p.locator('.viewport canvas').first()

  // 1) Open finish editor, change wallpaper to fluted temba & inspect canvas update
  await button(p, '마감').click()
  await frame(p)
  const beforeWp = await stage.screenshot()
  await button(p, '템바보드').click()
  await frame(p)
  expect((await stage.screenshot()).equals(beforeWp)).toBe(false)

  // 2) Switch bathroom view & customize marble tile, matte black hardware, and tiled half-wall
  await button(p, '공용 욕실 보기').click()
  await frame(p)
  const beforeBath = await stage.screenshot()
  await button(p, '비앙코 마블').first().click()
  await button(p, '매트 블랙').click()
  await button(p, '조적 하프월').click()
  await frame(p)
  expect((await stage.screenshot()).equals(beforeBath)).toBe(false)

  // 3) Enter 실사 VR mode, teleport to rooms, export 360° VR panorama, and exit cleanly
  await button(p, '실사 VR').click()
  await expect(p.locator('.vr-bar')).toBeVisible()
  await expect(p.locator('.tourHeading')).toContainText('갱신 필요')
  await p.locator('.vr-rooms button').filter({ hasText: '거실' }).click()
  await frame(p)
  const [dl] = await Promise.all([
    p.waitForEvent('download'),
    button(p, '360° VR 저장').click(),
  ])
  expect(dl.suggestedFilename()).toContain('360vr.jpg')
  await button(p, 'VR 나가기').click()
  await expect(p.locator('.vr-bar')).toBeHidden()
  expect(errors).toEqual([])
})

test('furniture browsing groups both collections by category and combines search with filters', async ({ page: p }) => {
  await p.goto('/')
  await ready(p)
  await button(p, '가구').click()
  const home = p.getByRole('group', { name: '우리집 가구', exact: true })
  const basic = p.getByRole('group', { name: '기본 가구', exact: true })
  const category = p.getByLabel('가구 종류')
  const search = p.getByRole('searchbox', { name: '가구 검색' })
  await expect(home.locator('button')).toHaveCount(19)
  await expect(basic.locator('button')).toHaveCount(18)
  const fridges = home.getByRole('group', { name: '냉장고', exact: true })
  await expect(fridges.locator('button')).toHaveCount(2)
  await expect(fridges).toContainText('우리집 미니 냉장고')
  await expect(basic.getByRole('group', { name: '냉장고', exact: true }).locator('button')).toHaveCount(1)
  await category.selectOption('냉장고')
  await expect(home.locator('button')).toHaveCount(2)
  await expect(basic.locator('button')).toHaveCount(1)
  await search.fill('미니냉장고')
  await expect(home.locator('button')).toHaveCount(1)
  await expect(basic).toHaveCount(0)
  await search.fill('없는가구')
  await expect(p.getByText('해당하는 가구가 없어요.')).toBeVisible()
  await button(p, '전체 가구 보기').click()
  await expect(home.locator('button')).toHaveCount(19)
  await expect(basic.locator('button')).toHaveCount(18)
  await category.selectOption('소파')
  const sofa = home.locator('button').filter({ hasText: '우리집 소파' })
  await expect(sofa).toHaveAttribute('draggable', 'true')
  await sofa.click()
  await expect(p.getByLabel('제품명')).toHaveValue('우리집 소파')
})

test('linked bathroom finishes persist and export a contractor sheet', async ({ page: p }) => {
  await p.goto('/')
  await ready(p)
  await button(p, '마감').click()
  await button(p, '모든 방 벽지 통일').click()
  await button(p, '화이트 마블').click()
  await p.getByRole('button', { name: '300×600', exact: true }).last().click()
  await button(p, '부부 욕실 보기').click()
  await frame(p)
  const sheet = p.locator('.finish-sheet:not(.samples)')
  await sheet.locator('summary').click()
  await expect(sheet).toContainText('600x1200')
  await expect(sheet).toContainText('300x600')
  await p.getByLabel('욕실 벽 제품명 · 품번').fill('Marble-001')
  await p.getByLabel('벽 타일 단가 (원/㎡)').fill('16000')
  await p.getByLabel('바닥 타일 단가 (원/㎡)').fill('20000')
  await expect(sheet).not.toContainText('단가 입력 필요')
  await expect(p.locator('.status')).toHaveText('저장됨')
  await p.reload()
  await ready(p)
  await button(p, '마감').click()
  await sheet.locator('summary').click()
  await expect(sheet).toContainText('Marble-001')
  const download = p.waitForEvent('download')
  await button(p, 'CSV 저장').click()
  expect((await download).suggestedFilename()).toContain('마감표.csv')
  await p.emulateMedia({ media: 'print' })
  await expect(p.locator('.finish-print')).toBeVisible()
  await expect(p.locator('.finish-print')).toContainText('부부 욕실')
  await expect(p.locator('.finish-print')).toContainText('공용 욕실')
  await expect(p.locator('.viewport')).toBeHidden()
})

test('material photo catalog applies to both baths, survives reload and clears stale codes', async ({
  page: p,
}) => {
  await p.goto('/')
  await ready(p)
  await button(p, '마감').click()
  const lib = p.locator('.samples')
  await lib.locator('summary').click()
  await lib.getByLabel('자재 이름').fill('Stone A')
  await lib.getByLabel('제품 코드').fill('S123')
  await lib.getByLabel('제품 링크').fill('https://example.com/stone')
  await lib.getByLabel('자재 단가 (원/㎡)').fill('18000')
  const png = await p.evaluate(() => {
    const c = document.createElement('canvas'),
      ctx = c.getContext('2d')!
    ctx.fillStyle = '#56999a'
    ctx.fillRect(0, 0, 300, 150)
    return c.toDataURL().split(',')[1]
  })
  await lib
    .getByLabel('자재 사진')
    .setInputFiles({ name: 'stone.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
  await expect(lib.getByAltText('자재 미리보기')).toBeVisible()
  await button(p, '등록하고 적용').click()
  await expect(lib).toContainText('적용 중')
  await expect(p.locator('.status')).toHaveText('저장됨')
  await p.reload()
  await ready(p)
  await button(p, '마감').click()
  const sheet = p.locator('.finish-sheet:not(.samples)')
  await sheet.locator('summary').click()
  await expect(sheet).toContainText('Stone A · S123')
  await expect(sheet).toContainText('https://example.com/stone')
  await expect(sheet.getByLabel('벽 타일 단가 (원/㎡)')).toHaveValue('18000')
  await expect(p.locator('.finish-print img')).toHaveCount(1)
  await button(p, '매트 블랙').click()
  await button(p, '4000 K').click()
  await button(p, '150 mm').click()
  await expect(sheet).toContainText('4000 K')
  await expect(sheet).toContainText('선반 깊이 150 mm')
  await expect(sheet).toContainText('S123')
  await button(p, '웜 스톤').click()
  await expect(sheet).not.toContainText('S123')
  await expect(sheet.getByLabel('벽 타일 단가 (원/㎡)')).toHaveValue('')
  await lib.locator('summary').click()
  await lib.getByRole('button', { name: /Stone A/ }).click()
  await expect(sheet).toContainText('S123')

  await lib.getByRole('button', { name: '복사' }).click()
  await lib.getByRole('button', { name: '욕실 바닥', exact: true }).click()
  await button(p, '등록하고 적용').click()
  await expect(p.locator('.finish-print img')).toHaveCount(2)
  await expect(sheet.getByLabel('바닥 타일 단가 (원/㎡)')).toHaveValue('18000')
})

test('both bathrooms share fixture designs through presets, reload, reset and undo', async ({
  page: p,
}) => {
  await p.goto('/')
  await ready(p)
  await button(p, '마감').click()
  await button(p, '공용 욕실 보기').click()
  await frame(p)
  const canvas = p.locator('.viewport canvas').first()
  const before = await canvas.screenshot()
  const variants = [
    '오크 서랍장',
    '벽걸이 양변기',
    '스톤 욕조',
    '사각 수전',
    '원형 레인샤워',
    '블랙 프레임',
  ]
  for (const name of variants) await button(p, name).click()
  await frame(p)
  expect((await canvas.screenshot()).equals(before)).toBe(false)
  await button(p, '부부 욕실 보기').click()
  await button(p, '웜 스톤').click()
  await expect(p.locator('.status')).toHaveText('저장됨')
  await p.reload()
  await ready(p)
  await button(p, '마감').click()
  for (const name of variants) await expect(button(p, name)).toHaveAttribute('aria-pressed', 'true')
  const sheet = p.locator('.finish-sheet:not(.samples)')
  await sheet.locator('summary').click()
  const rooms = sheet.locator('tr').filter({ hasText: /욕실 설비/ })
  await expect(rooms).toHaveCount(2)
  for (const name of variants.filter((n) => n !== '스톤 욕조'))
    await expect(rooms.filter({ hasText: name })).toHaveCount(2)
  await expect(rooms.filter({ hasText: '스톤 욕조' })).toHaveCount(1)
  await button(p, '설비 디자인 초기화').click()
  await expect(button(p, '기본 세면대')).toHaveAttribute('aria-pressed', 'true')
  await button(p, '실행 취소').click()
  await expect(button(p, '오크 서랍장')).toHaveAttribute('aria-pressed', 'true')
})

test('finish options expose distinct visual previews and preserve shared bathroom choices', async ({page:p})=>{
  await p.goto('/')
  await ready(p)
  await button(p,'마감').click()
  const group=p.getByRole('group',{name:'세면대',exact:true})
  const choices=group.getByRole('button')
  await expect(choices).toHaveCount(3)
  await expect(group.locator('.finish-preview')).toHaveCount(3)
  const art=await group.locator('.finish-preview').evaluateAll(nodes=>nodes.map(n=>n instanceof HTMLImageElement?n.src:n.innerHTML))
  expect(new Set(art).size).toBe(3)
  await expect(group.getByRole('button',{name:'기본 세면대',exact:true})).toHaveAttribute('aria-pressed','true')
  await group.getByRole('button',{name:'오크 서랍장',exact:true}).click()
  await expect(group.getByRole('button',{name:'오크 서랍장',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(group.getByRole('button',{name:'기본 세면대',exact:true})).toHaveAttribute('aria-pressed','false')
  await expect(p.getByRole('button',{name:'비앙코 마블',exact:true}).first().locator('.finish-preview')).toBeVisible()
  await expect(p.getByRole('button',{name:'유리 파티션',exact:true}).locator('svg')).toBeVisible()
  await button(p,'부부 욕실 보기').click()
  await expect(group.getByRole('button',{name:'오크 서랍장',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(p.locator('.status')).toHaveText('저장됨')
  await p.reload()
  await ready(p)
  await button(p,'마감').click()
  await expect(group.getByRole('button',{name:'오크 서랍장',exact:true})).toHaveAttribute('aria-pressed','true')
})

test('material cards reuse color maps and preserve accessible names',async({page:p})=>{
  await p.goto('/')
  await ready(p)
  await button(p,'마감').click()
  const marble=p.getByRole('button',{name:'비앙코 마블',exact:true}).first()
  await expect(marble).toHaveAttribute('data-preview','material')
  await expect(p.locator('.finish-option').filter({hasText:'재질 샘플'})).toHaveCount(0)
  await expect(marble).toHaveText('비앙코 마블')
  await expect(marble.locator('img.finish-preview')).toHaveAttribute('src',/^data:image\/png;base64,/)
  const basin=p.getByRole('group',{name:'세면대',exact:true})
  await expect(basin.getByRole('button',{name:'기본 세면대',exact:true})).toBeVisible()
  await expect(basin.locator('.finish-preview')).toHaveCount(3)
})

test('space studio navigates actual rooms, filters existing elements and preserves viewing state', async ({page:p})=>{
  await p.goto('/')
  await ready(p)
  await button(p,'공간').click()
  const map=p.locator('.space-map').first()
  await expect(map).toBeVisible()
  const master=map.getByRole('button',{name:'안방 이동',exact:true})
  const shape=await master.getAttribute('points')
  expect(shape).toBeTruthy()
  await master.click()
  await expect(master).toHaveAttribute('aria-pressed','true')
  await button(p,'편집').click()
  await expect(p.getByLabel('편집할 공간')).toHaveValue('master')
  await p.getByLabel('편집할 공간').selectOption('bath')
  await expect(p.locator('.space-studio')).toContainText('공용 욕실 세면대')
  await expect(p.locator('.space-studio')).not.toContainText('부부 욕실 세면대')
  await p.getByLabel('편집할 공간').selectOption('')
  await expect(p.locator('.space-studio')).toContainText('부부 욕실 세면대')
  await button(p,'보기 설정').click()
  await button(p,'절반').click()
  await expect(button(p,'절반')).toHaveAttribute('aria-pressed','true')
  await button(p,'좌우 뒤집기').click()
  await button(p,'둘러보기').click()
  await expect(master).not.toHaveAttribute('points',shape!)
  await p.locator('.space-plan summary').click()
  await expect(button(p,'새 도면 검토 · 베타')).toBeVisible()
})

test('live minimap supports movement, zoom, collapse and room jumps',async({page:p})=>{
  await p.setViewportSize({width:1280,height:900})
  await p.goto('/')
  await ready(p)
  await button(p,'1인칭').click()
  const map=p.locator('.walk-navigation-map')
  await expect(map).toBeVisible()
  const master=map.getByRole('button',{name:'미니맵에서 안방 이동',exact:true})
  await master.click()
  await expect(master).toHaveAttribute('aria-pressed','true')
  const marker=map.locator('.map-pose')
  await expect(marker).toHaveCount(1)
  const before=await marker.getAttribute('data-yaw')
  const stage=(await p.locator('.viewport').boundingBox())!
  await p.mouse.move(stage.x+stage.width*.48,stage.y+stage.height*.45)
  await p.mouse.down()
  await p.mouse.move(stage.x+stage.width*.48+70,stage.y+stage.height*.45,{steps:5})
  await p.mouse.up()
  await expect(marker).not.toHaveAttribute('data-yaw',before!)
  const original=await map.locator('svg.space-map').getAttribute('viewBox')
  await map.getByRole('button',{name:'미니맵 확대',exact:true}).click()
  await expect(map.locator('svg.space-map')).not.toHaveAttribute('viewBox',original!)
  await map.getByRole('button',{name:'미니맵 전체 보기',exact:true}).click()
  await expect(map.locator('svg.space-map')).toHaveAttribute('viewBox',original!)
  await map.getByRole('button',{name:'미니맵 접기',exact:true}).click()
  await expect(map.locator('svg.space-map')).toHaveCount(0)
  await map.getByRole('button',{name:'미니맵 펼치기',exact:true}).click()
  await expect(marker).toBeVisible()
})
test('photo tour map retains bundled capture position even after mirroring the current plan',async({page:p})=>{
  await p.setViewportSize({width:1280,height:900})
  await p.route('**/api/render-tour/artifacts',route=>route.fulfill({json:{ok:false}}))
  await p.goto('/')
  await ready(p)
  await button(p,'공간').click()
  await button(p,'보기 설정').click()
  await button(p,'좌우 뒤집기').click()
  await button(p,'실사 VR').click()
  const map=p.locator('.photo-navigation-map')
  await expect(p.locator('.tourFrame')).toHaveAttribute('aria-busy','false',{timeout:30000})
  await expect(map.locator('.map-pose')).toHaveAttribute('data-x','4550')
  await expect(map.locator('.map-pose')).toHaveAttribute('data-y','4650')
  await expect(map).toContainText('촬영 당시 도면')
  await map.getByRole('button',{name:'미니맵에서 주방 · 식당 이동',exact:true}).click()
  await expect(p.locator('.tourHeading strong')).toHaveText('주방')
  await expect(p.locator('.tourFrame')).toHaveAttribute('aria-busy','false',{timeout:30000})
  await expect(map.locator('.map-pose')).toHaveAttribute('data-x','5470')
  await expect(map.locator('.map-pose')).toHaveAttribute('data-y','3060')
  await button(p,'미니 평면도').click()
  await expect(map).toHaveCount(0)
  await button(p,'미니 평면도').click()
  await expect(map).toBeVisible()
  await button(p,'VR 나가기').click()
})

test('photo VR exposes independent in-room stations without replacing bundled images',async({page:p})=>{
  await p.setViewportSize({width:1280,height:900})
  await p.route('**/api/render-tour/artifacts',route=>route.fulfill({json:{ok:false}}))
  await p.goto('/')
  await ready(p)
  await button(p,'실사 VR').click()
  await expect(p.locator('.tourFrame')).toHaveAttribute('aria-busy','false',{timeout:30000})
  const group=p.getByRole('group',{name:'공간 내 촬영 지점',exact:true})
  await expect(group).toBeVisible()
  const base=group.getByRole('button',{name:/기본 시점/})
  await expect(base).toHaveAttribute('aria-pressed','true')
  const original=p.locator('.photo-navigation-map .map-pose')
  await expect(original).toHaveAttribute('data-x','4550')
  const next=group.getByRole('button',{name:/창가/})
  await next.click()
  await expect(p.locator('.tourHeading strong')).toHaveText('거실 · 창가')
  await expect(p.locator('.tourFrame')).toHaveAttribute('aria-busy','false',{timeout:60000})
  await expect(next).toHaveAttribute('aria-pressed','true')
  await expect(p.locator('.tourHeading')).toContainText('임시 3D')
  await base.click()
  await expect(p.locator('.tourFrame')).toHaveAttribute('aria-busy','false',{timeout:30000})
  await expect(original).toHaveAttribute('data-x','4550')
  await expect(p.locator('.tourHeading strong')).toHaveText('거실')
  await p.getByRole('button',{name:'VR 나가기',exact:true}).click()
})

test('same-view photo comparison keeps the approved image and only changes the preview',async({page:p})=>{
  await p.setViewportSize({width:1280,height:900})
  await p.route('**/api/render-tour/artifacts',route=>route.fulfill({json:{ok:false}}))
  await p.goto('/')
  await ready(p)
  await button(p,'실사 VR').click()
  const tour=p.locator('.photoTour')
  await expect(tour.locator('.tourFrame')).toHaveAttribute('aria-busy','false',{timeout:30000})
  for(const color of ['#a3b1be','#b49e87']){
    const data=await p.evaluate(color=>{
      const c=document.createElement('canvas');c.width=1024;c.height=512
      const ctx=c.getContext('2d')!;ctx.fillStyle=color;ctx.fillRect(0,0,1024,512)
      ctx.fillStyle='#fff';ctx.fillRect(20,20,160,160)
      return c.toDataURL('image/png').split(',')[1]
    },color)
    await tour.getByRole('button',{name:'이미지 관리',exact:true}).click()
    await tour.locator('input[type=file]').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')})
    const approve=tour.getByRole('button',{name:'현재 시안으로 등록',exact:true})
    await expect(approve).toBeEnabled({timeout:30000})
    await approve.click()
    await expect(tour.locator('.tourHeading')).toContainText('등록 이미지')
    await expect(tour.locator('.tourFrame')).toHaveAttribute('aria-busy','false',{timeout:30000})
  }
  await tour.getByRole('button',{name:'이미지 관리',exact:true}).click()
  await tour.getByRole('button',{name:'동일 시점 비교',exact:true}).click()
  const compare=tour.getByRole('group',{name:'동일 시점 비교',exact:true})
  await expect(compare.getByRole('button',{name:'기준 이미지'})).toHaveAttribute('aria-pressed','true')
  await compare.getByRole('button',{name:'이전 이미지'}).click()
  await expect(tour.locator('.tourFrame')).toHaveAttribute('aria-busy','false',{timeout:30000})
  await expect(compare.getByRole('button',{name:'이전 이미지'})).toHaveAttribute('aria-pressed','true')
  await compare.getByRole('button',{name:'비교 닫기'}).click()
  await expect(compare).toHaveCount(0)
  await expect(tour.locator('.tourHeading')).toContainText('등록 이미지')
  await tour.getByRole('button',{name:'이미지 관리',exact:true}).click()
  await expect(tour.getByRole('button',{name:'이전 이미지 복원',exact:true})).toBeVisible()
})
