import { test } from 'node:test'
import assert from 'node:assert/strict'
import { suggest } from '../src/analysis.ts'
import { draft } from '../src/assets.ts'
test('link or OCR suggestions preserve confirmed sizes, ID, version and draft', () => {
  const a = draft('desk')
  a.sources.w = '실측'
  a.version = 4
  const { next, notes } = suggest(a, {
    name: '베이지 소파',
    text: '2,750 x 910 x 880 mm',
    color: '#ccbb99',
  })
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

import { resolveLink, productUrl, referenceFor } from '../src/product-links.ts'
test('Coupang fallback preserves option identity, rejects other options and keeps measurements', async () => {
  const url = 'https://www.coupang.com/vp/products/8837525213?'
  const fail = async () => {
    throw Error('offline')
  }
  assert.equal(productUrl(url + 'tracking=x'), url.slice(0, -1))
  assert.ok(referenceFor(url + 'itemId=25754369484'))
  assert.throws(() => productUrl(url + 'itemId=1&itemId=2'))
  await assert.rejects(resolveLink(url + 'vendorItemId=42', [], fail))
  const info = await resolveLink(url, [], fail)
  assert.match(info.origin, /내장/)
  const { next } = suggest(draft('sofa'), info.data)
  assert.deepEqual(
    [next.kind, next.w, next.d, next.h, next.sources.h],
    ['frameDesk', 1200, 600, 740, '미확인'],
  )
  const other = await resolveLink(url, [], async () => ({ name: '다른 제품' }))
  assert.equal(other.data.w, undefined)
})
test('other links accept pasted labeled dimensions and preserve saved products', async () => {
  const url = 'https://example.org/desk'
  const fail = async () => {
    throw Error('offline')
  }
  const info = await resolveLink(url, [], fail, '철제 책상 화이트\n높이 74cm 깊이 60cm 폭 1,400mm')
  const { next } = suggest({ ...draft('custom'), url }, info.data)
  assert.deepEqual([next.kind, next.w, next.d, next.h], ['frameDesk', 1400, 600, 740])
  assert.equal((await resolveLink(url, [next], fail)).data.w, 1400)
})
