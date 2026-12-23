import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, parse } from '../src/project.ts'
import { lightingProfile, lightingPreset, times, type Period } from '../src/lighting.ts'
import { revision } from '../src/tour-data.ts'
import { isStarter } from '../src/studioSync.ts'
test('only untouched installations qualify for first sign-in auto pull', () => {
  const p = parse(JSON.stringify(initial()))
  assert.ok(isStarter(p))
  p.layouts[0].items[0].x += 1
  assert.ok(!isStarter(p))
  assert.ok(!isStarter({ ...initial(), active: 1 }))
})
test('time profiles are distinct, validated, and do not change the original revision', () => {
  const p = initial(),
    s = p.layouts[0].style
  const baseline = revision(p)
  assert.equal(lightingProfile(s), undefined)
  const revisions = new Set([baseline])
  for (const key of Object.keys(times) as Period[]) {
    s.lighting = lightingPreset(key)
    revisions.add(revision(parse(JSON.stringify(p))))
  }
  assert.equal(revisions.size, 5)
  assert.equal(lightingProfile(s)?.beam, 0)
  s.lighting!.lamp = -1
  assert.throws(() => parse(JSON.stringify(p)))
  delete s.lighting
  assert.equal(revision(p), baseline)
})
