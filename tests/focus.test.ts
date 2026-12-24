import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from '../src/architecture.ts'
import { axes, frame, wallSlide } from '../src/focus.ts'
test('the four elevations keep the far wall, hide the near wall and slide along screen right', () => {
  for (const mirrored of [true, false]) {
    for (const room of build(undefined, {}, mirrored).rooms) {
      for (const face of [0, 1, 2, 3] as const) {
        const n = axes[face],
          b = frame(room, face)
        const contains = (x: number, y: number) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1
        assert.ok(contains(room.x + n.x * 50, room.y + n.y * 50))
        assert.ok(!contains(room.x - n.x * 50, room.y - n.y * 50))
        const slide = wallSlide(room, face, 100)
        assert.equal(slide.x, room.x + [100, 0, -100, 0][face])
        assert.equal(slide.y, room.y + [0, 100, 0, -100][face])
      }
    }
  }
})
