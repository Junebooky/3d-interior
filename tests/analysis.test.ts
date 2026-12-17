import { test } from 'node:test'
import assert from 'node:assert/strict'
import { suggest } from '../src/analysis.ts'
import { draft } from '../src/assets.ts'
test('link or OCR suggestions preserve confirmed sizes, ID, version and draft', () => {
  const a = draft('desk')
  a.sources.w = '실측'
  a.version = 4
  const { next, notes } = suggest(a, { name: '베이지 소파', text: '2,750 x 910 x 880 mm', color: '#ccbb99' })
  assert.equal(next.kind, 'sofa')
  assert.equal(next.w, a.w)
  assert.equal(next.d, 910)
  assert.equal(next.h, 880)
  assert.equal(next.sources.h, '미확인')
  assert.equal(next.version, 4)
  assert.equal(next.id, a.id)
  assert.equal(notes.length, 2)
  assert.notEqual(a.d, next.d)
})
test('ambiguous listings and untrusted values cannot inject models or override dimensions', () => {
  const a = draft('chair')
  const { next } = suggest(a, {
    kind: 'invented',
    color: 'untrusted',
    text: '100x200x300 cm or 200x210x310',
    w: -1,
    h: 90000,
  })
  assert.deepEqual(next, { ...a, image: undefined })
})
