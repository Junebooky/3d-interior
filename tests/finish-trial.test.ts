import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, parse, blank } from '../src/project.ts'
import { startTrial, acceptTrial, undoPreview, previewStep } from '../src/finish-trial.ts'
import { manualFinish } from '../src/samples.ts'
test('temporary finishes keep the baseline immutable, preserve furniture and branch undo history', () => {
  const p = initial(),
    base = p.layouts[p.active]
  const t = startTrial(p)
  const wallpaper = { ...base, ...manualFinish(base, { wallFinish: 'linen' }) }
  const edit = { ...p, layouts: [wallpaper, ...p.layouts.slice(1)] }
  const step = previewStep(t, edit),
    back = undoPreview(step, true)
  assert.equal(back.current, p)
  assert.equal(undoPreview(back, false).current, edit)
  assert.equal(previewStep(back, edit).future.length, 0)
  assert.equal(acceptTrial(step, p, false), edit)
  const copy = acceptTrial(step, p, true)!
  assert.equal(copy.active, p.layouts.length)
  assert.notEqual(copy.layouts[copy.active].id, base.id)
  assert.equal(copy.layouts[copy.active].items, base.items)
  assert.equal(copy.layouts[copy.active].style.wallFinish, 'linen')
  assert.equal(copy.layouts[p.active], base)
  assert.notEqual(base.style.wallFinish, 'linen')
  assert.equal(parse(JSON.stringify(copy)).layouts.length, copy.layouts.length)
  assert.equal(acceptTrial(step, { ...p }, false), undefined)
  assert.equal(acceptTrial(back, p, true), undefined)
})
test('copy respects the 50 layout limit without blocking apply', () => {
  const p = { ...initial(), layouts: Array.from({ length: 50 }, () => blank()) }
  const changed = { ...p, layouts: [blank('새 마감'), ...p.layouts.slice(1)] }
  const trial = previewStep(startTrial(p), changed)
  assert.equal(acceptTrial(trial, p, true), undefined)
  assert.equal(acceptTrial(trial, p, false), changed)
})
