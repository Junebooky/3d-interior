import test from 'node:test'
import assert from 'node:assert/strict'
import { decide, fingerprint } from '../src/studioSync.ts'
import { initial, parse } from '../src/project.ts'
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
