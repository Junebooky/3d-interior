import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, parse, flipProject } from '../src/project.ts'
import { shot, zones, revision } from '../src/tour-data.ts'
import { build } from '../src/architecture.ts'
import { walkable, walkableCamera } from '../src/checks.ts'
import data from '../src/panoramas/base.json' with { type: 'json' }

test('the shipped tour matches default plan and cameras and avoids furniture', () => {
  const p = initial()
  assert.equal(revision(p), data.revision)
  assert.deepEqual(
    zones.map((id) => shot(p, id)),
    data.cameras,
  )
  for (const project of [p, flipProject(p)]) {
    const h = build(project.config, project.doorWidths, project.mirrored)
    for (const [i, l] of project.layouts.entries()) {
      for (const z of zones) {
        const pt = shot({ ...project, active: i }, z)
        assert.ok(walkable(pt, h, l.items) || walkableCamera(pt, h), `camera outside floor for ${z}`)
      }
    }
  }
  assert.throws(() => shot(p, 'living', p.config.height))
  assert.equal(shot(p, 'living', 1710).height, 1710)
})
test('photo revisions ignore identity, prices and labels but include the visual scene', () => {
  const p = initial(),
    l = p.layouts[0]
  const original = revision(p)
  l.items[0].price++
  l.name = '새 이름'
  l.items.reverse()
  assert.equal(original, revision(p))
  assert.notEqual(original, revision(flipProject(p)))
  for (const change of [
    () => l.items[0].x++,
    () => (l.style.light += 0.2),
    () => (l.style.oak = '#000000'),
    () => (l.builtIns = { 'counter-n': { dx: 10 } }),
    () => (p.config.height += 50),
  ]) {
    const before = revision(p)
    change()
    assert.notEqual(before, revision(p))
  }
})
test('legacy and duplicated layout keys migrate once and survive JSON', () => {
  const p = initial()
  for (const l of p.layouts) delete l.id
  const migrated = parse(JSON.stringify(p))
  assert.ok(migrated.layouts[0].id)
  assert.deepEqual(parse(JSON.stringify(migrated)), migrated)
  migrated.layouts[1].id = migrated.layouts[0].id
  const fixed = parse(JSON.stringify(migrated))
  assert.notEqual(fixed.layouts[0].id, fixed.layouts[1].id)
})
