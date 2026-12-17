import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from '../src/architecture.ts'
import { initial, parse } from '../src/project.ts'
import { revision } from '../src/tour-data.ts'
import { quantities, combinations, unify } from '../src/finishes.ts'

test('shared finish sets survive save, quotes are local to a layout and do not invalidate VR', () => {
  const p = initial(),
    l = p.layouts[p.active]
  const rev = revision(p)
  l.brief = { wall: 'M-10', floorRate: '24500' }
  assert.equal(revision(p), rev)
  for (const [, bath] of combinations) {
    l.style.bath = bath
    const saved = parse(JSON.stringify(p)).layouts[p.active]
    assert.deepEqual(saved.style.bath, bath)
    assert.deepEqual(saved.brief, l.brief)
    assert.notEqual(revision(p), rev)
  }
  l.brief.extra = '-4'
  assert.throws(() => parse(JSON.stringify(p)))
})
test('both bathroom quantities follow geometry, mirroring and door openings', () => {
  const p = initial(),
    h = build(p.config)
  const rooms = quantities(h)
  assert.equal(rooms.length, 2)
  assert.notEqual(rooms[0].floor, rooms[1].floor)
  assert.deepEqual(rooms, quantities(build(p.config, {}, true)))
  for (const r of rooms) {
    const id = h.rooms.find((v) => v.name === r.name)!.id
    const door = h.doors.find((v) => v.id.startsWith(id))!
    assert.equal(r.wall, (2 * (r.w + r.d) * h.config.height - door.r * h.config.doorTop) / 1e6)
  }
})
test('unifying wallpaper keeps art, tile and floor overrides', () => {
  const p = initial(),
    h = build(p.config),
    s = p.layouts[p.active].style
  s.overrides = { 'suite-w.segment0': '#bbccdd', 'suite-w.segment1': '#cccccc', west: '#eeeeee' }
  s.surfaces = { 'suite-w.segment0': { wallpaper: 'paint' }, 'bath-s.segment1': { tile: 'marble' } }
  const result = unify(h, s)
  assert.deepEqual(result.overrides, { 'suite-w.segment1': '#cccccc', west: '#eeeeee' })
  assert.deepEqual(result.surfaces, { 'bath-s.segment1': { tile: 'marble' } })
  assert.ok(s.surfaces['suite-w.segment0'])
})
