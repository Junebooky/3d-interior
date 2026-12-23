import { test } from 'node:test'
import assert from 'node:assert/strict'
import { align, clearance, isOutside, members, stageOutside, transform } from '../src/arrange.ts'
import { create, initial, parse, catalog } from '../src/project.ts'
import { build, defaults } from '../src/architecture.ts'
import { inspect, intersects } from '../src/checks.ts'
import { revision } from '../src/tour-data.ts'

test('editor metadata survives a round trip without invalidating approved panoramas', () => {
  const p = initial(),
    v = revision(p),
    f = p.layouts[0].items[0]
  f.locked = true
  f.groupId = 'set-1'
  assert.equal(revision(parse(JSON.stringify(p))), v)
  f.flipped = true
  assert.notEqual(revision(p), v)
  f.flipped = false
  assert.equal(revision(p), v)
  f.groupId = ' '
  assert.throws(() => parse(JSON.stringify(p)))
})
test('groups move rigidly around the selected member and a single lock prevents partial moves', () => {
  const a = { ...create('chair'), x: 4000, y: 4100, a: 0, groupId: 'g' }
  const b = { ...a, id: 'other', x: 4900 }
  const c = create('rug')
  const items = [a, b, c],
    picked = members(items, a)
  assert.equal(picked.length, 2)
  assert.equal(members(items, c, [a.id]).length, 3)
  const next = transform(items, a, picked, { x: 4200, a: 90 })!
  assert.deepEqual([next[1].x, next[1].y, next[1].a], [4200, 5000, 90])
  assert.equal(next[2], c)
  b.locked = true
  assert.equal(transform(items, a, picked, { x: 4400 }), undefined)
  assert.equal(transform(items, a, picked, { color: '#111111' })![0].color, '#111111')
})
test('gaps use furniture-local axes, reject blocked moves and snap nearby edges', () => {
  const h = build()
  for (const a of [0, 90, 37]) {
    const f = { ...create('chair'), x: 7200, y: 6100, a }
    const next = clearance(f, [f], h, 0, 150)
    assert.ok(next)
    assert.equal(inspect({ ...f, ...next }, [f], h).gaps[0], 150)
    assert.equal(clearance(f, [f], h, 0, 20000), undefined)
  }
  const f = { ...create('chair'), x: 7200, y: 6100, a: 0 }
  const nearby = { ...f, id: 'near', x: 8000, y: 6130 }
  assert.equal(align(f, [nearby], 10, h, true).y, 6130)
  assert.equal(align(f, [nearby], 10, h, false).y, 6100)
})
test('flush edit measures unrounded clearance for a fractional footprint', () => {
  const h = build()
  const f = { ...create('chair'), x: 7141.68, y: 6000, a: 0, w: 451 }
  const p = clearance(f, [f], h, 0, 0)
  assert.ok(p)
  const check = inspect({ ...f, ...p }, [f], h)
  assert.equal(check.gaps[0], 0)
  assert.ok(!check.issues.some((m) => m.includes('겹침')))
})
test('newly added furniture stages outside the building footprint with zero overlaps', () => {
  for (const mirrored of [false, true]) {
    const h = build(defaults, {}, mirrored)
    const items = [...initial().layouts[0].items]
    const staged: typeof items = []
    for (const [kind] of catalog.slice(0, 24)) {
      const next = stageOutside(create(kind), items, h)
      assert.equal(isOutside(next, h), true, `${kind} should be strictly outside building (mirrored=${mirrored})`)
      for (const prev of staged) {
        assert.equal(intersects(next, prev), false, `${kind} overlapped ${prev.kind}`)
      }
      staged.push(next)
      items.push(next)
    }
  }
})
