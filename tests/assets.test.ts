import { test } from 'node:test'
import assert from 'node:assert/strict'
import { draft, instantiate, readListing, validateAsset } from '../src/assets.ts'
import { initial, parse } from '../src/project.ts'
import { revision } from '../src/tour-data.ts'
import { furniture } from '../src/geometry.ts'
import { Box3 } from 'three'
test('catalog metadata is not a visual edit, placements are independent and persist', () => {
  const p = initial(),
    hash = revision(p)
  const a = readListing('베이지 소파 250×90×89 cm https://example.com', draft('sofa'))
  assert.equal(a.w, 2500)
  p.assets = [a]
  assert.equal(revision(p), hash)
  const item = instantiate(a)
  assert.notEqual(item.id, instantiate(a).id)
  p.layouts[0].items.push(item)
  assert.notEqual(revision(p), hash)
  assert.deepEqual(parse(JSON.stringify(p)).layouts[0].items.at(-1)?.product, item.product)
  p.assets.push(a)
  assert.throws(() => parse(JSON.stringify(p)))
  for (const bad of [
    { kind: 'bad' },
    { w: 0 },
    { version: 0 },
    { image: 'bad' },
    { url: 'javascript:alert(1)' },
    { sources: {} },
  ])
    assert.throws(() => validateAsset(JSON.parse(JSON.stringify({ ...a, ...bad }))))
})
test('five existing templates produce finite editor and render geometry', () => {
  for (const k of ['homeFridge', 'homeSofa', 'homeWardrobe1', 'homeWardrobe2', 'homeLiftTable'] as const) {
    const f = instantiate(draft(k))
    for (const renderDetail of [false, true]) {
      const box = new Box3().setFromObject(furniture(f, { renderDetail }))
      assert.ok(!box.isEmpty() && [...box.min, ...box.max].every(Number.isFinite))
    }
  }
})
