import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from '../src/architecture.ts'
import { create } from '../src/project.ts'
import { routes, auditItems } from '../src/routes.ts'

const partition = { ...create('desk'), x: 3600, y: 4265, w: 1180, d: 250, a: 90 }
test('the furnished route distinguishes a blocked corridor from fixed restrictions on either plan orientation', () => {
  for (const mirror of [false, true]) {
    const h = build(undefined, {}, mirror)
    const f = { ...partition, x: mirror ? h.w - partition.x : partition.x }
    const list = routes(h, [f], 600)
    const living = list.find((r) => r.room.id === 'living')!
    assert.equal(living.status, 'blocked')
    assert.deepEqual(living.blockers, [f])
    assert.equal(list.find((r) => r.room.id === 'west')?.status, 'open')
    assert.ok(list.some((r) => r.status === 'fixed' && r.blockers.length === 0))
  }
})
test('floor coverings and high hanging items leave the path unchanged, wider footprints restrict reach', () => {
  const h = build()
  const items = [
    { ...create('rug'), w: 1400, d: 1400, x: 3600, y: 4265 },
    { ...partition, z: 1850 },
  ]
  const before = JSON.stringify(items)
  assert.deepEqual(routes(h, items, 600), routes(h, [], 600))
  assert.ok(
    routes(h, [], 450).filter((r) => r.status === 'open').length >
      routes(h, [], 900).filter((r) => r.status === 'open').length,
  )
  assert.equal(before, JSON.stringify(items))
})
test('home audit groups all issues for a furniture item and includes door sweep', () => {
  const h = build(),
    s = h.doors.find((s) => !s.ext)!
  const item = { ...create('desk'), x: s.x, y: s.y, w: 500, d: 500 }
  const hits = auditItems(h, [item])
  assert.equal(hits.length, 1)
  assert.ok(hits[0].issues.includes('출입문 열림 간섭'))
})
import { initial, defaultBath } from '../src/project.ts'
import { studyRoom, palettes } from '../src/styling.ts'
test('both bathroom recommendations follow their shared tile colors independently of wallpaper', () => {
  const h = build(),
    l = initial().layouts[0],
    p = palettes[3]
  l.items = []
  l.style.bath = { ...defaultBath(), wallColor: p.wall, floorColor: p.oak }
  for (const id of ['bath', 'ensuite']) {
    const report = studyRoom(
      h,
      l,
      h.rooms.find((r) => r.id === id)!,
    )
    assert.deepEqual(
      report.tones.map((t) => t.color),
      [p.wall, p.oak],
    )
    assert.equal(report.palette, p)
  }
})
