import { test, expect } from '@playwright/test'
test('focus room, inspect walls, move wall furniture and restore the whole house', async ({
  page: p,
}) => {
  test.setTimeout(200000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/?showcase=0')
  const room = p.getByLabel('집중할 공간')
  const wall = p.getByLabel('벽면 정면 보기')
  await room.selectOption('bath')
  for (const face of ['0', '1', '2', '3']) {
    await wall.selectOption(face)
    await expect(wall).toHaveValue(face)
  }
  const btn = (name: string) => p.getByRole('button', { name, exact: true }).first()
  await btn('욕실 마감').click()
  await expect(p.getByLabel('욕실 설정', { exact: true })).toBeVisible()
  await room.selectOption('living')
  await wall.selectOption('1')
  await btn('가구').click()
  await p.locator('.catalog button').first().click()
  await expect(p.getByLabel('회전 °')).toHaveValue('90')
  const y = p.getByLabel('중심 Y', { exact: true })
  const start = Number(await y.inputValue())
  await btn('오른쪽으로 이동').click()
  await expect(y).toHaveValue(String(start + 100))
  await btn('위로 올리기').click()
  await expect(p.getByLabel('바닥 거리', { exact: true })).toHaveValue('100')
  await btn('집중 보기 종료').click()
  await expect(room).toHaveValue('')
  await expect(wall).toHaveCount(0)
  expect(errors).toEqual([])
})
