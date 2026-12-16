import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as T from 'three'
import { furniture } from '../src/geometry.ts'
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

test('offline render detail keeps the editor model envelope and increases mesh detail', () => {
  const layout = initial().layouts[0]
  let detailed = 0
  for (const f of layout.items) {
    const ordinary = furniture(f)
    const render = furniture(f, { renderDetail: true })
    const a = new T.Box3().setFromObject(ordinary)
    const b = new T.Box3().setFromObject(render)
    for (const axis of ['x', 'y', 'z'] as const) {
      assert.ok(Math.abs(a.min[axis] - b.min[axis]) <= .001, f.kind + ' min ' + axis)
      assert.ok(Math.abs(a.max[axis] - b.max[axis]) <= .001, f.kind + ' max ' + axis)
    }
    const vertices = (root: T.Object3D) => {
      let total = 0
      root.traverse((o) => {
        if (o instanceof T.Mesh) total += o.geometry.attributes.position.count
      })
      return total
    }
    if (vertices(render) > vertices(ordinary)) detailed++
    assert.ok(vertices(render) >= vertices(ordinary), f.kind)
  }
  assert.ok(detailed > 0)
})

test('high-detail catalog GLB assets exist and have valid glTF binary headers', () => {
  const kinds = [
    'homeWardrobe1',
    'homeWardrobe2',
    'homeSofa',
    'homeFridge',
    'homeRecycleBin',
    'homeWasherTower',
    'homeBed',
    'homeGamingDesk',
    'chair',
    'homeDishwasher',
    'homeAirPurifier',
    'rug',
    'homeTv',
    'homeTvStand',
    'homeSpeaker',
    'homeShelf',
    'homeMiniFridge',
    'homeUmbrellaStand',
    'homeLiftTable',
    'homeFloorLamp',
  ]
  for (const kind of kinds) {
    const file = resolve('model/assets/furniture', `${kind}.glb`)
    assert.ok(existsSync(file), `missing GLB asset: ${kind}`)
    const header = readFileSync(file).subarray(0, 4).toString('ascii')
    assert.equal(header, 'glTF', `invalid GLB magic for ${kind}`)
  }
})
