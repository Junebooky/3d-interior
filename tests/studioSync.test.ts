import test from 'node:test'
import assert from 'node:assert/strict'
import { decorCatalog } from '../src/decor.ts'
import { decide, fingerprint, isUntouchedInitial } from '../src/studioSync.ts'
import { CLOUD_MODEL_URL_RE, create, initial, parse } from '../src/project.ts'
test('sync requires a choice on first contact, conflict or revision rollback', () => {
  const base = { hash: 'first', revision: 2 }
  assert.equal(decide(undefined, 'first', 0), 'choose')
  assert.equal(decide(undefined, 'first', 1), 'choose')
  assert.equal(decide(base, 'local', 3), 'choose')
  assert.equal(decide(base, 'first', 1), 'choose')
  assert.equal(decide(base, 'first', 2), 'clean')
  assert.equal(decide(base, 'second', 2), 'push')
  assert.equal(decide(base, 'first', 3), 'pull')
})
test('canonical project tolerates jsonb key order, but detects an edited layout', async () => {
  const p = initial(),
    q = parse(JSON.stringify(Object.fromEntries(Object.entries(p).reverse())))
  assert.equal(await fingerprint(p), await fingerprint(q))
  q.layouts[0].items[0].x += 1
  assert.notEqual(await fingerprint(p), await fingerprint(q))
})
test('isUntouchedInitial ignores generated UUIDs and detects user layout edits', () => {
  const fresh = initial()
  assert.equal(isUntouchedInitial(fresh), true)
  const edited = initial()
  edited.layouts[0].items.push(create('homeSofa'))
  assert.equal(isUntouchedInitial(edited), false)
})
test('all 40 decor 3D assets and Supabase Storage GLB URLs round-trip cleanly while untrusted model URLs fail', async () => {
  const p = initial()
  for (const [kind] of decorCatalog) p.layouts[0].items.push(create(kind))
  const validCloudGlb =
    'https://rvaowhriekibxtcpyalu.supabase.co/storage/v1/object/public/home-studio-public/df474fca-160a-4f59-84b4-dd6609b48567/models/' +
    'a'.repeat(64) +
    '.glb'
  assert.equal(CLOUD_MODEL_URL_RE.test(validCloudGlb), true)
  p.layouts[0].items.push({ ...create('custom'), model: validCloudGlb })
  const roundTripped = parse(JSON.stringify(p))
  assert.equal(await fingerprint(roundTripped), await fingerprint(p))

  const bad = structuredClone(p)
  bad.layouts[0].items.at(-1)!.model = 'https://evil.example.com/model.glb'
  assert.throws(() => parse(JSON.stringify(bad)))
})
