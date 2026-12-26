import { test, expect, type Page } from '@playwright/test'
import type { Project } from '../src/project.ts'

async function saved(page: Page) {
  return page.evaluate(
    () =>
      new Promise<Project>((resolve, reject) => {
        const req = indexedDB.open('home-studio')
        req.onsuccess = () => {
          const db = req.result
          const get = db.transaction('projects').objectStore('projects').get('home-studio:1')
          get.onsuccess = () => {
            db.close()
            if (!get.result) return reject(new Error('No local project'))
            resolve(JSON.parse(get.result))
          }
          get.onerror = () => reject(get.error)
        }
      }),
  )
}
async function halves(page: Page) {
  return page
    .locator('.viewport canvas')
    .first()
    .evaluate(async (node) => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const c = document.createElement('canvas')
      c.width = 240
      c.height = 180
      const ctx = c.getContext('2d')!
      ctx.drawImage(node as HTMLCanvasElement, 0, 0, c.width, c.height)
      return [10, 130].map((x) =>
        Array.from(ctx.getImageData(x, 25, 100, 130).data).reduce((sum, n) => sum + n, 0),
      )
    })
}
test('live split uses the same view, isolates storage and supports cancel, undo, apply and copy', async ({
  page: p,
}) => {
  test.setTimeout(300000)
  await p.setViewportSize({ width: 1120, height: 780 })
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  const btn = (name: string) => p.getByRole('button', { name, exact: true }).first()
  await p.goto('/?showcase=0')
  await p.getByLabel('집중할 공간').selectOption('bath')
  await p.getByLabel('벽면 정면 보기').selectOption('0')
  await btn('욕실 마감').click()
  await btn('전후 비교').click()
  const initial = await saved(p)
  const orig = await halves(p)
  await btn('테라조').click()
  const after = await halves(p)
  expect(after[0]).not.toEqual(orig[0])
  expect(after[1]).not.toEqual(orig[1])
  await btn('나눠 보기').click()
  const split = await halves(p)
  if (process.env.CAPTURE_FINISH) await p.screenshot({ path: '/tmp/desk10.png' })
  expect(split).toEqual([orig[0], after[1]])
  const divider = p.getByRole('slider', { name: '변경 전 표시 비율' })
  await divider.press('ArrowRight')
  await expect(divider).toHaveAttribute('aria-valuenow', '51')
  await btn('원본 꾹 보기').hover()
  await p.mouse.down()
  expect(await halves(p)).toEqual(orig)
  await p.mouse.up()
  await expect(divider).toBeVisible()
  expect(await saved(p)).toEqual(initial)
  await btn('취소').click()
  expect(await halves(p)).toEqual(orig)
  await btn('전후 비교').click()
  await btn('비앙코 마블').click()
  await p.getByTitle('실행 취소', { exact: true }).click()
  await expect(btn('적용')).toBeDisabled()
  await p.getByTitle('다시 실행', { exact: true }).click()
  await btn('새 시안 저장').click()
  await expect.poll(async () => (await saved(p)).layouts.length).toBe(initial.layouts.length + 1)
  const copy = await saved(p)
  expect(copy.layouts.slice(0, -1)).toEqual(initial.layouts)
  expect(copy.layouts[copy.active].style.bath?.wallTile).toBe('marble')
  await btn('전후 비교').click()
  await btn('테라조').click()
  await btn('적용').click()
  await expect
    .poll(async () => (await saved(p)).layouts[copy.active].style.bath?.wallTile)
    .toBe('terrazzo')
  await p.getByTitle('실행 취소', { exact: true }).click()
  await expect
    .poll(async () => (await saved(p)).layouts[copy.active].style.bath?.wallTile)
    .toBe('marble')
  expect(errors).toEqual([])
})

test.describe('phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  test('touch wipe and hold return to the same split and leave original finishes untouched', async ({
    page: p,
  }) => {
    test.setTimeout(200000)
    const btn = (name: string) => p.getByRole('button', { name, exact: true }).first()
    await p.goto('/?showcase=0')
    await p.getByLabel('집중할 공간').selectOption('bath')
    await p.getByLabel('벽면 정면 보기').selectOption('0')
    await btn('욕실 마감').tap()
    await btn('전후 비교').tap()
    await btn('테라조').tap()
    await btn('나눠 보기').tap()
    const slider = p.getByRole('slider', { name: '변경 전 표시 비율' })
    const client = await p.context().newCDPSession(p)
    if (process.env.CAPTURE_FINISH) await p.screenshot({ path: '/tmp/phone10.png' })
    const box = await slider.boundingBox()
    const y = box!.y + box!.height / 2
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, py = y) =>
      client.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ id: 1, x, y: py }],
      })
    await touch('touchStart', 195)
    await touch('touchMove', 285)
    await touch('touchEnd')
    await expect(slider).toHaveAttribute('aria-valuenow', '73')
    const hold = await btn('원본 꾹 보기').boundingBox()
    await touch('touchStart', hold!.x + 25, hold!.y + 15)
    await expect(slider).toHaveCount(0)
    await touch('touchEnd')
    await expect(slider).toHaveAttribute('aria-valuenow', '73')
    await expect(btn('적용')).toBeInViewport()
    await btn('취소').tap()
    await expect(btn('테라조')).toHaveAttribute('aria-pressed', 'false')
  })
})
