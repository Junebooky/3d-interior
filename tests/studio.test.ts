import test from 'node:test'
import assert from 'node:assert/strict'
import { build, defaults, distance, rect, validateConfig } from '../src/architecture.ts'
import {
  calcDrumDoorMaxAngle,
  inspect,
  intersects,
  gap,
  sweep,
  snap,
  supportHeight,
  walkable,
  walkableCamera,
} from '../src/checks.ts'
import {
  flipProject,
  reflectItem,
  catalog,
  create,
  defaultBath,
  hasInteractiveModel,
  hasSpeakerAudio,
  initial,
  parse,
  validUrl,
} from '../src/project.ts'
import { buildWalkGrid, findGridPath, ResidentSim } from '../src/residents.ts'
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
  assert.equal(minX('dress-wall') - maxX('ensuite-s.segment0'), 980)
  assert.equal(part('dress-wall').w, 720)
  assert.ok(home.parts.some((p) => p.id === 'dress-storage.mirror'))
  const vanity = home.builtIns.find((b) => b.id === 'dress-storage')!
  assert.equal(vanity.defaultColor, '#ffffff')
  assert.ok(vanity.y + vanity.d / 2 <= minY('dress-wall'))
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
test('home furniture options fit mirrored 56A and homeFridge uses fridge checks', () => {
  const homeKinds = [
    'homeWardrobe1',
    'homeWardrobe2',
    'homeSofa',
    'homeFridge',
    'homeRecycleBin',
    'homeBed',
    'homeGamingDesk',
    'homeGamingMonitor',
    'homeWasherTower',
    'homeAirPurifier',
    'homeDishwasher',
    'homeTv',
    'homeTvStand',
    'homeSpeaker',
    'homeShelf',
    'homeMiniFridge',
    'homeLiftTable',
    'homeUmbrellaStand',
    'homeFloorLamp',
  ] as const
  assert.ok(homeKinds.every((k) => catalog.some((c) => c[0] === k)))
  const w1 = create('homeWardrobe1'),
    w2 = create('homeWardrobe2'),
    sofa = create('homeSofa'),
    bin = create('homeRecycleBin'),
    qBed = create('bed'),
    hBed = create('homeBed'),
    gDesk = create('homeGamingDesk'),
    gMon = create('homeGamingMonitor'),
    tower = create('homeWasherTower'),
    air = create('homeAirPurifier'),
    dish = create('homeDishwasher'),
    hTv = create('homeTv'),
    hStand = create('homeTvStand'),
    hSpk = create('homeSpeaker'),
    hShelf = create('homeShelf'),
    mini = create('homeMiniFridge'),
    lift = create('homeLiftTable'),
    umb = create('homeUmbrellaStand'),
    lamp = create('homeFloorLamp')
  assert.deepEqual([w1.w, w1.d, w1.h], [1670, 550, 2100])
  assert.deepEqual([w2.w, w2.d, w2.h], [3300, 650, 2150])
  assert.deepEqual([sofa.w, sofa.d, sofa.h], [2950, 1000, 900])
  assert.deepEqual([bin.w, bin.d, bin.h], [380, 440, 1200])
  assert.deepEqual([qBed.w, qBed.d], [1650, 2200])
  assert.deepEqual([hBed.w, hBed.d, hBed.h], [1650, 2200, 970])
  assert.deepEqual([gDesk.w, gDesk.d, gDesk.h], [1600, 800, 1260])
  assert.deepEqual([gMon.w, gMon.d, gMon.h], [820, 260, 540])
  assert.deepEqual([tower.w, tower.d, tower.h], [686, 844, 1968])
  assert.deepEqual([air.w, air.d, air.h], [380, 406, 712])
  assert.deepEqual([dish.w, dish.d, dish.h], [555, 500, 450])
  assert.deepEqual([hTv.w, hTv.d, hTv.h, hTv.z], [1447, 40, 828, 920])
  assert.deepEqual([hStand.w, hStand.d, hStand.h], [2600, 400, 340])
  assert.deepEqual([hSpk.w, hSpk.d, hSpk.h, hSpk.z], [210, 310, 360, 340])
  assert.deepEqual([hShelf.w, hShelf.d, hShelf.h], [1200, 300, 1250])
  assert.deepEqual([mini.w, mini.d, mini.h, mini.open], [480, 500, 840, 450])
  assert.deepEqual([lift.w, lift.d, lift.h], [1200, 540, 372])
  assert.deepEqual([umb.w, umb.d, umb.h], [220, 220, 860])
  assert.deepEqual([lamp.w, lamp.d, lamp.h], [360, 360, 1580])
  const mirrored = build(defaults, {}, true)
  for (const kind of homeKinds) {
    const item = reflectItem(create(kind), mirrored.w)
    assert.deepEqual(inspect(item, [], mirrored).issues, [], kind)
  }
  assert.equal(w2.open, 0)
  assert.equal(sofa.material, '가죽')
  const start = initial()
  assert.equal(start.layouts[0].items.length, 5)
  const placedFridge = start.layouts[0].items.find((i) => i.kind === 'homeFridge')!
  const placedBin = start.layouts[0].items.find((i) => i.kind === 'homeRecycleBin')!
  const placedTower = start.layouts[0].items.find((i) => i.kind === 'homeWasherTower')!
  const placedUmbrella = start.layouts[0].items.find((i) => i.kind === 'homeUmbrellaStand')!
  const placedLamp = start.layouts[0].items.find((i) => i.kind === 'homeFloorLamp')!
  assert.ok(placedFridge.y < placedBin.y)
  assert.deepEqual(inspect(placedFridge, start.layouts[0].items, mirrored).issues, [])
  assert.deepEqual(inspect(placedBin, start.layouts[0].items, mirrored).issues, [])
  assert.deepEqual(inspect(placedTower, start.layouts[0].items, mirrored).issues, [])
  assert.deepEqual(inspect(placedUmbrella, start.layouts[0].items, mirrored).issues, [])
  assert.deepEqual(inspect(placedLamp, start.layouts[0].items, mirrored).issues, [])
  const maxAngTight = calcDrumDoorMaxAngle(placedTower, mirrored, start.layouts[0].items)
  assert.ok(maxAngTight >= 60 && maxAngTight <= 105, `expected <=105, got ${maxAngTight}`)
  const utilityOpened = build(defaults, {}, true, { 'utility-divider.850': { hidden: true } })
  const maxAngOpen = calcDrumDoorMaxAngle(placedTower, utilityOpened, start.layouts[0].items)
  assert.ok(maxAngOpen > maxAngTight)
  const fridge = create('homeFridge')
  const blocker = { ...create('chair'), x: fridge.x + 650, y: fridge.y + 300, w: 100, d: 100 }
  assert.deepEqual(inspect(fridge, [fridge, blocker], home).issues, ['냉장고 문 열림 간섭'])
  assert.deepEqual(inspect({ ...fridge, top: 120 }, [], home).issues, [])
  assert.deepEqual(inspect({ ...fridge, top: 130 }, [], home).issues, ['냉장고장 높이 부족'])
  const mounted = [hStand, hTv, hSpk].map((it) => reflectItem(it, mirrored.w))
  for (const it of mounted) assert.deepEqual(inspect(it, mounted, mirrored).issues, [], it.kind)
  const islandDish = { ...reflectItem(dish, mirrored.w), x: 4230, y: 2190 }
  assert.equal(supportHeight(islandDish, [], mirrored), 880)
  assert.ok(inspect(islandDish, [], mirrored).issues.includes('벽 또는 고정 설비와 겹침'))
  assert.deepEqual(inspect({ ...islandDish, z: 880 }, [], mirrored).issues, [])
  const withZ = initial()
  withZ.layouts[0].items.push({ ...islandDish, z: 880 })
  assert.deepEqual(parse(JSON.stringify(withZ)).layouts[0].items.at(-1)?.z, 880)
})
test('built-in fixtures and glass partitions can be edited, hidden, opened and mirrored', () => {
  const base = build()
  assert.equal(base.builtIns.length, 28)
  assert.equal(base.rooms.find((r) => r.id === 'pantry')?.mat, 'tile')
  assert.equal(base.rooms.find((r) => r.id === 'closet')?.mat, 'tile')
  assert.ok(base.parts.some((p) => p.id.startsWith('storage-core.shoe')))
  assert.ok(base.parts.some((p) => p.id.startsWith('pantry-shelf-n.luggage')))
  assert.ok(base.parts.some((p) => p.id.startsWith('bedding-pantry-n.duvet')))
  assert.ok(base.parts.some((p) => p.id.startsWith('bedding-pantry-w.pillow')))
  assert.ok(base.builtIns.some((b) => b.id === 'closet-pantry-n'))
  assert.ok(base.builtIns.some((b) => b.id === 'closet-pantry-w'))
  assert.ok(base.builtIns.some((b) => b.id === 'closet-pantry-e'))
  assert.equal(
    base.parts.some((p) => p.owner?.startsWith('closet-pantry') && /duvet|pillow|luggage|umbrella/.test(p.id)),
    false,
  )
  assert.equal(walkable({ x: 550, y: 3150 }, base, []), true)
  assert.equal(walkable({ x: 2700, y: 6500 }, base, []), false)
  const opened = build(defaults, {}, false, {
    'bed-divider.4950': { mode: 'open', hidden: true },
    'main-wc': { hidden: true },
    'dress-storage': { w: 900, dx: -100, a: 90, color: '#abcdef' },
  })
  assert.equal(walkable({ x: 2700, y: 6500 }, opened, []), true)
  assert.equal(opened.solid.some((s) => s.id === 'main-wc'), false)
  const dress = opened.builtIns.find((b) => b.id === 'dress-storage')!
  assert.equal(dress.w, 900)
  assert.equal(dress.a, 90)
  assert.equal(dress.color, '#abcdef')
  const wallMode = build(defaults, {}, false, { 'bed-divider.4950': { mode: 'wall' } })
  assert.equal(walkable({ x: 2700, y: 6500 }, wallMode, []), false)
  assert.ok(wallMode.parts.some((p) => p.id === 'bed-divider.4950.solidwall' && p.role === 'wall'))
  const p = initial()
  p.layouts[0].builtIns = {
    'main-wc': { dx: 120, dy: -50, w: 450, a: 90, color: '#ffffff' },
    'bed-divider.4950': { mode: 'open', hidden: true },
  }
  const roundTrip = parse(JSON.stringify(p))
  assert.deepEqual(roundTrip, p)
  const flipped = flipProject(roundTrip)
  assert.equal(flipped.layouts[0].builtIns!['main-wc'].dx, -120)
  assert.equal(flipped.layouts[0].builtIns!['main-wc'].a, -90)
  assert.throws(() => parse(JSON.stringify({ ...p, layouts: [{ ...p.layouts[0], builtIns: { unknown: {} } }] })))
})
test('kitchen bay cover spans 800mm cabinet opening and doors expose swing metadata', () => {
  const base = build(defaults, {}, false)
  const flipped = build(defaults, {}, true)
  assert.ok(base.bayCover.width > 740 && base.bayCover.width < 810)
  assert.equal(base.bayCover.topZ, 1964)
  assert.equal(base.bayCover.bottomZ, 24)
  assert.equal(flipped.bayCover.x, flipped.w - base.bayCover.x)
  assert.equal(base.doors.length, 7)
  assert.ok(base.doors.some((d) => d.ext && d.id === 'west.3770'))
  assert.ok(base.doors.filter((d) => !d.ext).length === 6)
})
test('residents navigate across all habitable rooms seamlessly through doorways', () => {
  const flipped = build(defaults, {}, true)
  const items = initial().layouts[0].items
  const grid = buildWalkGrid(flipped, items)
  for (const roomId of ['living', 'kitchen', 'master', 'west', 'east', 'hall', 'utility']) {
    assert.ok((grid.roomCells.get(roomId)?.length ?? 0) > 0, `expected cells in ${roomId}`)
  }
  const livingCell = grid.roomCells.get('living')![0]
  for (const roomId of ['kitchen', 'master', 'west', 'east', 'utility']) {
    const dest = grid.roomCells.get(roomId)![0]
    const path = findGridPath(grid.cells, livingCell, dest)
    assert.ok(path.length > 0, `expected walkable BFS path from living to ${roomId}`)
  }
  const sim = new ResidentSim()
  sim.syncEnvironment(flipped, items)
  assert.equal(sim.hasActive(), false)
  sim.setActive({ woman: true, man: true })
  assert.equal(sim.hasActive(), true)
  for (let i = 0; i < 120; i++) sim.update(40)
  sim.setActive({ woman: false, man: false })
  assert.equal(sim.hasActive(), false)
  // First-person camera walks freely over placed beds/tables while structural walls remain solid.
  const liftPos = reflectItem(create('homeLiftTable'), flipped.w)
  assert.equal(walkableCamera({ x: liftPos.x, y: liftPos.y }, flipped), true)
  assert.equal(walkableCamera({ x: 5250, y: 8300 }, flipped), false)
  // Speaker exposes interactive music control and bed reveals newborn baby when residents are active.
  assert.equal(hasSpeakerAudio('homeSpeaker'), true)
  assert.equal(hasInteractiveModel('homeSpeaker'), true)
  const withBed = [...items, reflectItem(create('homeBed'), flipped.w)]
  sim.syncEnvironment(flipped, withBed)
  assert.equal(sim.hasBabyOnBed(), false)
  sim.setActive({ woman: true, man: false })
  assert.equal(sim.hasBabyOnBed(), true)
  sim.setActive({ woman: false, man: false })
  assert.equal(sim.hasBabyOnBed(), false)
})
test('photoreal style, wallpaper finishes, surfaces, and bathroom configuration round-trip cleanly', () => {
  const p = initial()
  p.layouts[0].style = {
    ...p.layouts[0].style,
    photoreal: true,
    wallFinish: 'temba',
    surfaces: {
      living: { color: '#f2ece1', tile: 'porcelain', tileSize: '600x600', groutWidth: 2, gloss: 0.4 },
    },
    bath: {
      ...defaultBath(),
      wallTile: 'marble',
      hardware: 'black',
      partition: 'brick',
      groutWidth: 2.5,
      mirrorLed: false,
    },
  }
  const parsed = parse(JSON.stringify(p))
  assert.deepEqual(parsed, p)
  const badGrout = structuredClone(p)
  badGrout.layouts[0].style.bath!.groutWidth = 20
  assert.throws(() => parse(JSON.stringify(badGrout)))
  const badWp = JSON.parse(JSON.stringify(p))
  badWp.layouts[0].style.wallFinish = 'invalid_wp'
  assert.throws(() => parse(JSON.stringify(badWp)))
})
