import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkSpace, MiB, budget, sameShot, type CloudRow } from '../src/cloudTour.ts'
import { initial } from '../src/project.ts'
import { revision, tourShot } from '../src/tour-data.ts'
test('cloud VR upload limits and content reuse', () => {
  checkSpace(180 * MiB, 20 * MiB)
  checkSpace(budget, 20 * MiB, true)
  for (const n of [0, NaN, -1, 20 * MiB + 1]) assert.throws(() => checkSpace(0, n))
  assert.throws(() => checkSpace(budget, 1))
  assert.throws(() => checkSpace(NaN, 1))
})
test('cloud VR requires matching layout, revision and physical eye position', () => {
  const p = initial(),
    l = p.layouts[p.active],
    rev = revision(p),
    camera = tourShot(p, 'living')
  const row = { layout_id: l.id, station_id: 'living', capture: { rev, camera } } as CloudRow
  assert.ok(sameShot(row, p, rev))
  assert.equal(sameShot({ ...row, layout_id: 'different' }, p, rev), false)
  assert.equal(sameShot(row, p, 'stale'), false)
  camera.x += 50
  assert.equal(sameShot(row, p, rev), false)
})
