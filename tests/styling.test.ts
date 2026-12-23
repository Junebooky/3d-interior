import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from '../src/architecture.ts'
import { initial, create, defaultBath, parse, flipProject } from '../src/project.ts'
import { revision, tourStations, isStation } from '../src/tour-data.ts'
import { studyRoom, styledLayout, palettes } from '../src/styling.ts'

test('fine points follow mirroring, retain the photo revision, and never use blocked spots', () => {
  const p = initial(),
    l = p.layouts[0],
    old = revision(p)
  l.vrPins = [{ room: 'living', x: 4650, y: 4650 }]
  assert.equal(revision(p), old)
  assert.deepEqual(parse(JSON.stringify(p)).layouts[0].vrPins, l.vrPins)
  const points = tourStations(p)
  const left = points.find((v) => v.id === 'living-left')!,
    right = points.find((v) => v.id === 'living-right')!
  assert.ok(left.x < right.x - 2000)
  assert.equal(points.find((v) => v.id === 'living-pin-1')?.x, 4650)
  const mirrored = flipProject(p)
  assert.equal(tourStations(mirrored).find((v) => v.id === 'living-pin-1')?.x, build().w - 4650)
  assert.equal(isStation('living-pin-25'), false)
  assert.equal(isStation('../living'), false)
  l.items.push({ ...create('homeSofa'), x: 4650, y: 4650 })
  assert.ok(!tourStations(p).some((v) => v.id === 'living-pin-1'))
  l.vrPins[0].x = 1.5
  assert.throws(() => parse(JSON.stringify(p)))
})
test('style choices keep furniture, tile specifications and protected finishes unchanged', () => {
  const p = initial(),
    l = p.layouts[0]
  l.items.push(...[create('homeSofa'), create('homeLiftTable'), create('rug')])
  l.style.bath = defaultBath()
  l.style.overrides = { a: '#eeaa99' }
  l.assigned = { paper: 'paper', floor: 'oak' }
  l.brief = { paper: 'silk', floorRate: '12000' }
  const before = JSON.stringify(p)
  for (const pal of palettes) {
    const next = styledLayout(l, pal, { walls: true, floor: true, light: true })
    assert.equal(next.style.wall, pal.wall)
    assert.deepEqual(next.items, l.items)
    assert.deepEqual(next.style.bath, l.style.bath)
    assert.deepEqual(next.style.overrides, l.style.overrides)
    assert.deepEqual(next.assigned, { floor: 'oak' })
    assert.equal(next.brief?.paper, undefined)
    const onlyLight = styledLayout(l, pal, { walls: false, floor: false, light: true })
    assert.deepEqual(onlyLight.assigned, l.assigned)
    assert.equal(onlyLight.style.wall, l.style.wall)
  }
  assert.equal(JSON.stringify(p), before)
})
test('floor coverage clips overlapping footprints and ignores rugs and suspended units', () => {
  const p = initial(),
    l = p.layouts[0],
    h = build(p.config, p.doorWidths, p.mirrored)
  const room = h.rooms.find((v) => v.id === 'living')!
  const desk = { ...create('desk'), w: 1000, d: 1000, x: room.x, y: room.y, a: 30 }
  l.items = [
    desk,
    { ...desk, id: 'second' },
    { ...create('rug'), x: room.x, y: room.y },
    { ...create('tv'), x: room.x, y: room.y, z: 900 },
  ]
  const analysis = studyRoom(h, l, room)
  assert.ok(Math.abs(analysis.fraction * analysis.area - 1) < 0.025)
  assert.ok(analysis.conflicts.some((c) => c.issue.includes('겹침')))
  assert.equal(analysis.tips.length, 9)
})

test('seating advice uses real edge distance even if both items are rotated', () => {
  const p = initial(),
    l = p.layouts[0],
    h = build(p.config, p.doorWidths, p.mirrored)
  const room = h.rooms.find((v) => v.id === 'living')!
  l.items = [
    { ...create('homeSofa'), x: 4400, y: 6100, a: 90 },
    { ...create('homeLiftTable'), x: 5600, y: 6100, a: 90 },
  ]
  assert.equal(studyRoom(h, l, room).seatingGap, 430)
})

test('bath-only styling preserves furniture and fixtures while clearing stale tile quotes', () => {
  const p = initial(),
    l = p.layouts[0]
  l.style.bath = { ...defaultBath(), shelfDepth: 150 }
  p.samples = [
    {
      target: 'paper',
      id: 'my-paper',
      sku: '',
      name: 'my paper',
      color: '#ededed',
      rate: '',
      size: '300x600',
      image: '',
      url: '',
    },
  ]
  l.assigned = { paper: 'my-paper', wall: 'old-tile', floor: 'old-floor' }
  l.brief = { wallRate: '5000', floorRate: '5500', paper: 'my paper' }
  const before = JSON.stringify(l)
  for (const pal of palettes) {
    const next = styledLayout(l, pal, { walls: false, floor: false, light: false, bath: true })
    assert.equal(next.style.bath?.shelfDepth, 150)
    assert.equal(next.style.wall, l.style.wall)
    assert.equal(next.style.bath?.wallColor, pal.wall)
    assert.deepEqual(next.items, l.items)
    assert.deepEqual(next.assigned, { paper: 'my-paper' })
    assert.deepEqual(next.brief, { paper: 'my paper' })
    parse(JSON.stringify({ ...p, layouts: [next], active: 0 }))
  }
  assert.equal(JSON.stringify(l), before)
})
