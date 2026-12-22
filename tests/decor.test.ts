import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { decorCatalog } from '../src/decor.ts'
import { furniture } from '../src/geometry.ts'
import { build } from '../src/architecture.ts'
import { create, initial, reflectItem, parse } from '../src/project.ts'
import { inspect } from '../src/checks.ts'
import { revision } from '../src/tour-data.ts'

test('decor fits the furnished mirrored plan and round trips without touching existing pieces', () => {
  const p = initial(),
    l = p.layouts[p.active],
    h = build(p.config, p.doorWidths, p.mirrored, l.builtIns)
  const original = structuredClone(l.items),
    previous = revision(p)
  const pieces = decorCatalog.map(([k]) => reflectItem(create(k), h.w))
  l.items.push(...pieces)
  assert.notEqual(previous, revision(p))
  assert.deepEqual(l.items.slice(0, original.length), original)
  for (const f of pieces) assert.deepEqual(inspect(f, l.items, h).issues, [], f.kind)
  assert.equal(revision(parse(JSON.stringify(p))), revision(p))
})
test('decor fits the same metric bounds in the editor and offline export with tagged materials', () => {
  for (const [kind] of decorCatalog) {
    const f = create(kind)
    for (const renderDetail of [false, true]) {
      const obj = furniture(f, { renderDetail })
      const bounds = new T.Box3().setFromObject(obj, true)
      const dims = bounds.getSize(new T.Vector3()).multiplyScalar(1000)
      assert.ok(dims.distanceTo(new T.Vector3(f.w, f.h, f.d)) < 0.001, kind)
      assert.ok(Math.abs(bounds.min.y) < 1e-6)
      const surfaces: string[] = []
      obj.traverse((child) => {
        if (!(child instanceof T.Mesh)) return
        assert.ok(child.material instanceof T.MeshStandardMaterial)
        assert.ok(child.userData.studioMaterial)
        surfaces.push(child.userData.studioMaterial)
      })
      assert.ok(surfaces.length > 1 && surfaces.length < 50, kind)
      if (kind === 'entrySlider') assert.equal(surfaces.filter((v) => v === 'furniture-glass').length, 3)
      if (kind === 'oliveTree' || kind === 'strelitzia') assert.ok(surfaces.includes('foliage'))
    }
  }
})
