import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, parse, defaultBath } from '../src/project.ts'
import { build } from '../src/architecture.ts'
import { revision } from '../src/tour-data.ts'
import { installSample, manualFinish, targets, type Sample } from '../src/samples.ts'
const sample: Sample = {
  id: 'v1',
  name: 'Stone',
  target: 'wall',
  sku: 'S1',
  url: 'https://example.com/a',
  color: '#ababab',
  size: '300x600',
  rate: '20000',
  image: '',
}
test('catalog and prices are nonvisual, materials round trip and unlink independently', () => {
  const p = initial(),
    l = p.layouts[p.active],
    h = build(p.config)
  const before = revision(p)
  p.samples = targets.map((target) => ({ ...sample, target, id: target }))
  assert.equal(revision(p), before)
  for (const v of p.samples) Object.assign(l, installSample(l, h, v, defaultBath()))
  assert.notEqual(revision(p), before)
  const saved = parse(JSON.stringify(p)).layouts[p.active]
  assert.deepEqual(saved.assigned, { paper: 'paper', wall: 'wall', floor: 'floor' })
  assert.equal(saved.brief?.wallRate, '20000')
  assert.equal(saved.style.bath?.wallTileSize, '300x600')
  const light = manualFinish(saved, { bath: { ...saved.style.bath!, mirrorLed: false } })
  assert.deepEqual(light.assigned, saved.assigned)
  const changed = manualFinish(saved, { bath: { ...saved.style.bath!, wallColor: '#123456' } })
  assert.equal(changed.brief?.wallRate, undefined)
  assert.equal(changed.brief?.floorRate, '20000')
  assert.deepEqual(changed.assigned, { paper: 'paper', floor: 'floor' })
  assert.equal(saved.brief?.wall, 'Stone · S1')
})
test('reject unsupported material links, images and dangling selections', () => {
  const p = initial()
  for (const patch of [
    { url: 'javascript:alert(1)' },
    { image: 'file:///bad.jpg' },
    { size: '0x0' },
    { rate: '-20' },
  ]) {
    p.samples = [{ ...sample, ...patch } as Sample]
    assert.throws(() => parse(JSON.stringify(p)))
  }
  p.samples = [sample]
  p.layouts[p.active].assigned = { floor: sample.id }
  assert.throws(() => parse(JSON.stringify(p)))
})
import { materialCatalog } from '../src/materialCatalog.ts'
test('manufacturer references can be registered and applied to both bathroom surfaces and wallpaper', () => {
  const p = initial(),
    h = build(p.config),
    layout = p.layouts[0]
  p.samples = materialCatalog.map((v, i) => ({ ...v, id: 'ref' + i, image: '', rate: '' }))
  for (const sample of p.samples) Object.assign(layout, installSample(layout, h, sample, defaultBath()))
  const l = parse(JSON.stringify(p)).layouts[0]
  assert.equal(l.style.bath?.wallTileSize, '300x600')
  assert.equal(l.style.bath?.floorTileSize, '600x600')
  assert.ok(l.brief?.paper?.includes('PR033-01'))
})
