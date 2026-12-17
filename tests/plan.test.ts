import { test } from 'node:test'
import assert from 'node:assert/strict'
import { block, planModel, checkDrawing, trace, clashes, type Drawing } from '../src/plan.ts'
import { draft } from '../src/assets.ts'
const plan: Drawing = { version: 1, width: 5000, depth: 4000, height: 2400, blocks: [], image: '' }
test('scale wall pixels on separate axes and ignore thin annotations', () => {
  const pixels = new Uint8ClampedArray(100 * 100 * 4)
  for (let x = 10; x < 80; x++) for (const y of [10, 11, 12, 35]) pixels[4 * (x + 100 * y) + 3] = 255
  assert.deepEqual(trace(pixels, 100, 100, plan), [block('벽', 500, 400, 3500, 120, 2400)])
})
test('door is clear below header, window has glass and sill, furniture intersects wall', () => {
  const p: Drawing = {
    ...plan,
    blocks: [
      block('문', 0, 0, 900, 120, 2400),
      block('창문', 900, 0, 2000, 120, 2400),
      block('벽', 2900, 0, 2100, 120, 2400),
    ],
  }
  assert.deepEqual(
    planModel(p).children.map((m) => m.name),
    ['header-0', 'sill-1', 'header-1', 'glass-1', 'wall-2'],
  )
  const a = draft('sofa')
  p.blocks.push({ type: '제품', x: 1000, y: 0, z: 0, product: a, w: a.w, d: a.d, h: a.h })
  assert.deepEqual(clashes(p), [4])
  assert.ok(planModel(p).children.length === 6)
  p.blocks[3].x = 4500
  assert.throws(() => checkDrawing(p))
})

import { cameras } from '../src/plan.ts'
test('VR station avoids obstructions and rejects unsafe heights', () => {
  const p = {
    ...plan,
    blocks: [block('바닥', 0, 0, 5000, 4000, 2400), block('벽', 2400, 0, 200, 4000, 2400)],
  }
  assert.ok(cameras(p)[0].x < 2200)
  assert.throws(() => cameras(p, 2400))
  p.blocks[1] = block('벽', 0, 0, 5000, 4000, 2400)
  assert.deepEqual(cameras(p), [])
})
