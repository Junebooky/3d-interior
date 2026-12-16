import test from 'node:test'
import assert from 'node:assert/strict'
import { build, defaults, distance, rect, validateConfig } from '../src/architecture.ts'
import { inspect, intersects, gap, sweep, snap, walkable } from '../src/checks.ts'
import { flipProject, reflectItem, catalog, create, initial, parse, validUrl } from '../src/project.ts'
const home = build()
test('unique shells and floor slabs including wall bearings in millimetres', () => {
  assert.equal(new Set(home.parts.map((p) => p.id)).size, home.parts.length)
  assert.ok(home.parts.every((r) => r.w > 0 && r.d > 0 && r.h > 0))
  assert.deepEqual(
    home.rooms.filter((r) => ['living', 'master', 'west', 'east'].includes(r.id)).map((r) => [r.w, r.d]),
    [
      [3700, 4730],
      [2700, 3150],
      [2700, 3120],
      [3500, 3850],
    ],
  )
  assert.equal(home.doors.length, 7)
  assert.equal(home.rooms.find((r) => r.id === 'hall')!.d - defaults.inside, 1150)
})
test('Pythagorean ruler', () => assert.equal(distance({ x: 3000, y: 5000 }, { x: 6000, y: 9000 }), 5000))
test('nonintersecting parallel oblique furniture and crossing axes', () => {
  const a = rect(0, 0, 2100, 300, 45)
  assert.equal(intersects(a, rect(0, 500, 2100, 300, 45)), false)
  assert.equal(intersects(a, rect(0, 500, 2100, 300, 135)), true)
  assert.equal(intersects(a, rect(0, 500, 2100, 300, -45)), true)
})
test('clear travel checks whole leading edge and ignores flush contact', () => {
  const a = rect(0, 0, 500, 300)
  assert.ok(Math.abs(gap(a, rect(1000, 200, 500, 200), 0) - 500) < 0.001)
  assert.equal(gap(a, rect(1000, 300, 500, 200), 0), Infinity)
  assert.equal(intersects(a, rect(500, 0, 500, 300)), false)
})
test('door sweeps and furniture that blocks an arc without touching its hinge', () => {
  const d = home.doors[1]
  assert.ok(sweep(rect(2140, 5100, 160, 180), d))
  assert.ok(!sweep(rect(2160, 5620, 50, 40), d))
  assert.ok(!sweep(rect(2020, 4560, 80, 80), d))
  const f = { ...create('chair'), x: 2170, y: 5150 }
  assert.ok(inspect(f, [f], home).issues.includes('출입문 열림 간섭'))
})
test('fridge swing, drawer extension and side clearances are evaluated independently', () => {
  const f = create('fridge'),
    chair = { ...create('chair'), x: f.x + 650, y: f.y + 300, w: 100, d: 100 }
  assert.deepEqual(inspect(f, [f, chair], home).issues, ['냉장고 문 열림 간섭'])
  assert.deepEqual(inspect({ ...f, open: 0 }, [f, chair], home).issues, [])
  const drawer = create('drawers')
  assert.ok(
    inspect(drawer, [drawer, { ...chair, x: 3500, y: 6580 }], home).issues.includes(
      '앞쪽 개폐 공간 부족',
    ),
  )
  assert.deepEqual(inspect({ ...f, side: 120 }, [f], home).issues, ['설치 여유 부족'])
})
test('nominal width, wall thickness, clear distances, wall snap and ceiling stay synchronized', () => {
  const f = { ...create('sofa'), x: 7250, w: 2950 }
  assert.deepEqual(inspect(f, [f], home).gaps.slice(0, 2), [315, 315])
  const altered = build({ ...defaults, living: 3900, kitchen: 3600, inside: 160 })
  assert.deepEqual(inspect(f, [f], altered).gaps.slice(0, 2), [295, 495])
  assert.equal(altered.parts.find((p) => p.id === 'living')!.w, 3900)
  assert.ok(inspect({ ...f, w: 3700 }, [], home).issues.length > 0)
  assert.equal(snap({ ...f, x: 6950 }, 10, home, true).x, 6935)
  assert.ok(inspect({ ...f, h: 2310 }, [], home).issues.includes('천장 높이 부족'))
  assert.deepEqual(inspect({ ...f, h: 2310 }, [], build({ ...defaults, height: 2400 })).issues, [])
  assert.throws(() => validateConfig({ ...defaults, height: 2100 }))
})
test('doorway is traversable, perimeter and furniture are solid', () => {
  assert.ok(walkable({ x: 2200, y: 4780 }, home, []))
  assert.ok(!walkable({ x: 1200, y: 4780 }, home, []))
  assert.ok(!walkable({ x: 0, y: 0 }, home, []))
  assert.ok(!walkable({ x: 7200, y: 6320 }, home, [create('sofa')]))
})
test('every catalog preset and sample layout fits by itself', () => {
  for (const [kind] of catalog) assert.deepEqual(inspect(create(kind), [], home).issues, [], kind)
  const items = initial().layouts[1].items
  for (const f of items) assert.deepEqual(inspect(f, items, build(defaults, {}, true)).issues, [])
})
test('versioned JSON, malformed data and link protocols', () => {
  const p = initial()
  assert.deepEqual(parse(JSON.stringify(p)), p)
  assert.throws(() => parse('{"version":0}'))
  p.layouts[1].items[0].w = -1
  assert.throws(() => parse(JSON.stringify(p)))
  assert.equal(validUrl('javascript:alert(1)'), false)
  assert.equal(validUrl('https://example.com'), true)
})
test('measured door span survives a grid change and updates the arc and jamb', () => {
  const key = 'bed-n.1860'
  const house = build({ ...defaults, west: 2800 }, { [key]: 820 })
  const s = house.doors.find((d) => d.id === key)!
  assert.equal(s.r, 860)
  const jamb = house.solid.find((r) => r.id === key + '.jamb0')!
  assert.equal(s.x - jamb.x, 860)
  assert.throws(() => build(defaults, { 'west.3770': 1250 }))
  assert.throws(() => build(defaults, { unknown: 800 }))
})
test('horizontal reflection preserves every part and mirrors all hinges and obstacles after calibration', () => {
  const config = { ...defaults, west: 2900, master: 3500 }
  const right = build(config),
    left = build(config, {}, true)
  assert.equal(left.w, 12800)
  for (const list of ['parts', 'solid', 'rooms'] as const) {
    for (const [i, a] of right[list].entries()) {
      const b = left[list][i]
      assert.equal(a.id, b.id)
      assert.ok(Math.abs(a.x + b.x - left.w) < 1e-7)
      assert.deepEqual([a.y, a.d, a.w], [b.y, b.d, b.w])
    }
  }
  for (const [i, d] of right.doors.entries()) {
    const m = left.doors[i]
    assert.equal(m.start, 180 - d.start)
    assert.equal(m.end, 180 - d.end)
    assert.equal(m.x + d.x, left.w)
  }
  const f = { ...create('chair'), x: 2310, y: 5150, a: 30 }
  const leftItem = reflectItem(f, left.w)
  assert.ok(inspect(leftItem, [], left).issues.includes('출입문 열림 간섭'))
  assert.deepEqual(inspect(leftItem, [], left).issues, inspect(f, [], right).issues)
  assert.equal(walkable({ x: left.w - 2370, y: 4780 }, left, []), true)
})
test('legacy layouts migrate once and mirrored and original orientations both round-trip', () => {
  const p = initial()
  assert.ok(p.mirrored)
  const original = flipProject(p)
  const legacy = JSON.parse(JSON.stringify(original))
  delete legacy.mirrored
  assert.deepEqual(parse(JSON.stringify(legacy)), p)
  assert.deepEqual(parse(JSON.stringify(original)), original)
  assert.deepEqual(flipProject(original), p)
  assert.equal(p.layouts[1].items.find((i) => i.kind === 'bed')!.x, 1850)
  assert.equal(p.layouts[1].items.find((i) => i.kind === 'bed')!.a, -90)
  const left = build(defaults, {}, true)
  const roomX = (id: string) => left.rooms.find((r) => r.id === id)!.x
  assert.ok(
    roomX('master') < roomX('living') &&
      roomX('living') < roomX('east') &&
      roomX('east') < roomX('west'),
  )
  assert.equal(roomX('entry'), 11590)
})

test('56A openings, wall faces and millimetre chains correspond to the detailed drawing', () => {
  const part = (id: string) => home.parts.find((p) => p.id === id)!
  const minY = (id: string) => part(id).y - part(id).d / 2,
    maxY = (id: string) => part(id).y + part(id).d / 2
  const minX = (id: string) => part(id).x - part(id).w / 2,
    maxX = (id: string) => part(id).x + part(id).w / 2
  assert.equal(minY('living-s.segment0') - minY('living-w.segment0'), 3530)
  assert.equal(minY('living-s.segment0') - minY('suite-w.segment1'), 3530)
  assert.equal(part('living-w.segment0.base1').h, 100)
  assert.equal(part('living-w.segment0').h - 100, 2150)
  assert.equal(part('suite-w.segment1').h, 2250)
  assert.equal(
    home.parts.some((p) => p.id === 'suite-w.segment1.base-1'),
    false,
  )
  assert.equal(minY('master-s.segment0') - minY('suite-w.segment1'), 2650)
  assert.equal(minY('master-s.segment0') - maxY('ensuite-s.segment0'), 3700)
  assert.equal(minY('ensuite-s.segment0') - maxY('suite-n.segment0'), 2230)
  assert.equal(minX('master-s.9370.track') - maxX('suite-w.segment1'), 200)
  assert.equal(minX('east.segment2') - maxX('master-s.9370.track'), 850)
  assert.equal(minX('dress-storage.core') - maxX('ensuite-s.segment0'), 980)
  assert.equal(part('dress-storage.core').w, 720)
  assert.equal(minY('west-s.segment0') - maxY('bed-n.segment0'), 3000)
  assert.equal(minY('east-s.segment0') - maxY('bed-n.segment1'), 3000)
  assert.equal(minY('balcony-s.segment0') - maxY('east-s.segment1'), 830)
  assert.equal(minX('balcony-e.segment0') - maxX('balcony-w.segment0'), 2250)
  assert.equal(part('bed-divider.4950.track').d, 2150)
  assert.deepEqual(
    ['living-s.5860', 'master-s.9370', 'east-s.3240', 'west-s.680'].map((id) => part(id + '.track').w),
    [3000, 2300, 1800, 1500],
  )
  assert.equal(part('counter-s.slab').w, 1540)
  assert.equal(maxY('ensuite-s.segment0') - maxY('counter-s.slab'), 1200)
  assert.equal(maxX('bath-s.segment1') - minX('bath-s.segment1'), 1630)
  const mirror = build(defaults, {}, true)
  assert.equal(mirror.dimensions.length, 31)
  home.dimensions.forEach((d, i) => {
    const flipped = mirror.dimensions[i]
    assert.equal(flipped.mm, d.mm)
    assert.equal(flipped.p.x + d.p.x, mirror.w)
    assert.equal(flipped.q.x + d.q.x, mirror.w)
    assert.equal(distance(d.p, d.q), d.mm)
  })
})
test('fridge envelope, height clearance and mirror use the same physical recess', () => {
  for (const mirrored of [true, false]) {
    const h = build(defaults, {}, mirrored)
    const head = h.parts.find((p) => p.id === 'bath-e.fridge-head')!
    assert.deepEqual([head.w, head.d, head.z], [820, 1800, 1980])
    const f = create('fridge'),
      item = mirrored ? reflectItem(f, h.w) : f
    assert.deepEqual(inspect({ ...item, top: 130 }, [], h).issues, [])
    assert.deepEqual(inspect({ ...item, top: 131 }, [], h).issues, ['냉장고장 높이 부족'])
    assert.deepEqual(
      inspect({ ...item, x: mirrored ? 5500 : 7000, y: 4700, h: 2000, open: 0 }, [], h).issues,
      [],
    )
  }
})
test('old reference heights migrate once, user overrides survive', () => {
  const p = initial()
  delete p.planRevision
  p.config.ensuite = 2320
  p.config.height = 2300
  const migrated = parse(JSON.stringify(p))
  assert.deepEqual(migrated.config, defaults)
  migrated.config.ensuite = 2320
  assert.deepEqual(parse(JSON.stringify(migrated)), migrated)
  p.config.height = 2450
  p.config.ensuite = 2410
  assert.deepEqual(parse(JSON.stringify(p)).config, p.config)
})
