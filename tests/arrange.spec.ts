import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
test('on-plan clearance, keyboard steps, lock, persistent group and temporary visibility', async ({
  page: p,
}) => {
  test.setTimeout(180000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('https://*.supabase.co/**', (r) => r.fulfill({ json: [] }))
  await p.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      if (
        args[0] === '315' &&
        this.canvas.classList.contains('overlay') &&
        args[1] < this.canvas.clientWidth / 2
      )
        this.canvas.dataset.gap = JSON.stringify(args.slice(1, 3))
      draw.apply(this, args)
    }
  })
  const btn = (name: string) => p.getByRole('button', { name, exact: true }).first()
  await p.goto('/')
  await btn('2D 평면').click()
  await btn('가구').click()
  await p.locator('.catalog button').first().click()
  async function enter(name: string, value: number) {
    const field = p.getByLabel(name, { exact: true })
    await field.fill(String(value))
    await field.press('Enter')
  }
  await enter('가로', 2950)
  await enter('중심 X', 5250)
  await enter('중심 Y', 6320)
  const tag = p.locator('canvas.overlay')
  await expect(tag).toHaveAttribute('data-gap', /.+/)
  const [x, y] = JSON.parse((await tag.getAttribute('data-gap'))!)
  const bounds = (await tag.boundingBox())!
  await p.mouse.click(bounds.x + x, bounds.y + y)
  await enter('도면 간격 mm', 200)
  await expect(p.locator('.gaps b').first()).toHaveText('200')
  await btn('왼쪽 간격 수정').click()
  await enter('왼쪽 간격', 315)
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('Shift+ArrowLeft')
  const cx = p.getByLabel('중심 X', { exact: true })
  await expect(cx).toHaveValue('5160')
  await p.getByTitle('위치 잠금', { exact: true }).click()
  await p.keyboard.press('ArrowRight')
  await expect(cx).toHaveValue('5160')
  await expect(cx).toBeDisabled()
  await p.getByTitle('위치 잠금 해제').click()
  await p.getByTitle('여러 가구 선택').click()
  await p.locator('.batchList input').first().check()
  await btn('선택한 가구 묶기').click()
  await p.keyboard.press('ArrowRight')
  await expect(cx).toHaveValue('5170')
  await p.getByTitle('잠시 숨기기').click()
  await btn('숨긴 가구 2개 표시').click()
  await btn('저장').click()
  const done = p.waitForEvent('download')
  await btn('모든 시안 내보내기').click()
  const data = JSON.parse(readFileSync(await (await done).path(), 'utf8'))
  const items = data.layouts[0].items
  expect(items[0].groupId).toBeTruthy()
  expect(items[0].groupId).toBe(items.at(-1).groupId)
  expect(items[0].hidden).toBeUndefined()
  expect(errors).toEqual([])
})
