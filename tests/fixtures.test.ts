import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from '../src/architecture.ts'
import { fixtureParts } from '../src/fixtures.ts'
import { initial, parse, defaultBath } from '../src/project.ts'
import { revision } from '../src/tour-data.ts'
import { fixtureKeys, fixtureOptions, validFixtures } from '../src/fixture-options.ts'

const choices = {
  basin: 'oak',
  wc: 'suspended',
  tap: 'round',
  shower: 'square',
  tub: 'stone',
  mirror: 'dark',
} as const
test('bath styles render at both installations without altering the plan or solids', () => {
  const h = build(),
    snapshot = structuredClone(h)
  assert.deepEqual(fixtureParts(h), h.parts)
  const parts = fixtureParts(h, choices)
  for (const prefix of ['main', 'en']) {
    for (const id of ['basin.design-drawer0', 'wc.design-bowl', 'basin.design-stem', 'shower.head'])
      assert.ok(parts.some((p) => p.id === prefix + '-' + id))
    assert.ok(!parts.some((p) => p.id === prefix + '-wc.tank'))
  }
  assert.equal(parts.filter((p) => p.id.includes('tub.design-drain')).length, 1)
  assert.equal(new Set(parts.map((p) => p.id)).size, parts.length)
  assert.deepEqual(h, snapshot)
  const mirrored = build(undefined, {}, true)
  const other = new Map(fixtureParts(mirrored, choices).map((p) => [p.id, p]))
  const width = h.config.west + h.config.east + h.config.living + h.config.master
  for (const p of parts.filter((p) => p.id.includes('design-') || p.id.includes('-shower.'))) {
    const m = other.get(p.id)!
    assert.ok(Math.abs(p.x + m.x - width) < 0.001, p.id)
    assert.ok(Math.abs(p.y - m.y) < 0.001, p.id)
    assert.ok(p.w > 0 && p.h > 0 && p.d > 0 && p.z + p.h <= h.config.height)
  }
})
test('fixture styles follow edits and hidden fixtures and survive backup', () => {
  const p = initial(),
    l = p.layouts[p.active],
    old = revision(p)
  l.style.bath = { ...defaultBath(), fixtures: choices }
  assert.notEqual(revision(p), old)
  const restored = parse(JSON.stringify(p))
  assert.deepEqual(restored.layouts[p.active].style.bath?.fixtures, choices)
  const h = build(p.config, {}, true, {
    'main-tub': { hidden: true },
    'en-basin': { hidden: true },
    'main-basin': { w: 630, a: 90 },
  })
  const parts = fixtureParts(h, choices)
  assert.ok(!parts.some((p) => p.owner === 'main-tub' || p.owner === 'en-basin'))
  assert.equal(parts.find((p) => p.id === 'main-basin.design-drawer0')!.w, 630 * 0.96)
  for (const k of fixtureKeys)
    for (const v of Object.keys(fixtureOptions[k])) assert.ok(validFixtures({ [k]: v }))
  for (const v of [{ wc: 'bad' }, { bad: 'oak' }, null, []]) {
    Object.assign(l.style.bath, { fixtures: v })
    assert.throws(() => parse(JSON.stringify(p)))
  }
})
