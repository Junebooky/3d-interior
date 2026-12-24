import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { decorCatalog } from '../src/decor.ts'
import { furniture } from '../src/geometry.ts'
import { build } from '../src/architecture.ts'
import { create, initial, reflectItem, parse } from '../src/project.ts'
import { inspect } from '../src/checks.ts'
import { revision } from '../src/tour-data.ts'
import { parseBlenderProgressLine, parseRemainingSeconds } from '../model/render-bridge.ts'
import { decorStationsFor, formatRemaining } from '../src/decor-stations.ts'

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
      if (kind === 'glassCoffeeTable') assert.equal(surfaces.filter((v) => v === 'furniture-glass').length, 1)
      if (kind === 'oliveTree' || kind === 'strelitzia' || kind === 'rubberTree' || kind === 'hangingPlanter')
        assert.ok(surfaces.includes('foliage'))
      if (kind === 'rubberTree') assert.ok(surfaces.includes('china'))
    }
  }
})

test('decor stations cover all angles in the room plus open-plan neighbor and skip staged outside items', () => {
  const p = initial()
  const l = p.layouts[p.active]
  const h = build(p.config, p.doorWidths, p.mirrored, l.builtIns)
  const roomCenter = (id: string) => {
    const r = h.rooms.find((v) => v.id === id)!
    return { ...create('strelitzia'), x: r.x, y: r.y }
  }
  const livingTargets = decorStationsFor(h, p, roomCenter('living'))
  assert.equal(livingTargets[0], 'living')
  for (const angle of ['living-window', 'living-entry', 'living-left', 'living-right', 'kitchen']) {
    assert.ok(livingTargets.includes(angle as typeof livingTargets[number]), `missing ${angle} in ${livingTargets}`)
  }
  const kitchenTargets = decorStationsFor(h, p, roomCenter('kitchen'))
  assert.equal(kitchenTargets[0], 'kitchen')
  assert.ok(kitchenTargets.includes('living'))
  const eastTargets = decorStationsFor(h, p, roomCenter('balcony'))
  assert.equal(eastTargets[0], 'east')
  assert.ok(eastTargets.includes('east-left') && eastTargets.includes('east-right'))
  const entryTargets = decorStationsFor(h, p, roomCenter('entry'))
  assert.equal(entryTargets[0], 'living-entry')
  assert.ok(entryTargets.includes('living'))
  const dressTargets = decorStationsFor(h, p, roomCenter('dress'))
  assert.equal(dressTargets[0], 'master')
  assert.ok(dressTargets.includes('master-window'))
  const pantryTargets = decorStationsFor(h, p, roomCenter('pantry'))
  assert.equal(pantryTargets[0], 'kitchen')
  // Outside-plan staged items should not trigger wasted room renders.
  assert.deepEqual(decorStationsFor(h, p, { ...create('strelitzia'), x: 1000, y: h.d + 2000 }), [])
})

test('Blender Cycles stdout parser extracts station, sample progress and remaining time', () => {
  assert.deepEqual(parseBlenderProgressLine('STUDIO_STATION living-entry'), {
    event: 'station',
    station: 'living-entry',
  })
  assert.deepEqual(
    parseBlenderProgressLine('Fra:1 Mem:612.00M | Remaining:01:24.35 | Sample 48/128'),
    { event: 'sample', sample: 48, totalSamples: 128, remainingSec: 84 },
  )
  assert.deepEqual(parseBlenderProgressLine("Saved: '/tmp/living.png'"), { event: 'saved' })
  assert.equal(parseRemainingSeconds('01:02:05.00'), 3725)
  assert.equal(formatRemaining(84), '약 1분 24초 남음')
  assert.equal(formatRemaining(32), '약 32초 남음')
})
