import type { Room, Point } from './architecture.ts'

export const faces = ['위쪽', '오른쪽', '아래쪽', '왼쪽'] as const
export type Face = 0 | 1 | 2 | 3
export const axes = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
] as const

// Clip at the design room boundary. In elevation remove the near half,
// so the opposite wall cannot obscure the selected face.
export function frame(r: Room, face?: Face) {
  const x0 = r.x - (face === 1 ? 0 : r.w / 2),
    x1 = r.x + (face === 3 ? 0 : r.w / 2)
  const y0 = r.y - (face === 2 ? 0 : r.d / 2),
    y1 = r.y + (face === 0 ? 0 : r.d / 2)
  return { x0, x1, y0, y1 }
}
export function wallSlide(p: Point, face: Face, delta: number) {
  const n = axes[face]
  return { x: p.x - n.y * delta, y: p.y + n.x * delta }
}
