import {
  corners,
  fixtureNames,
  offset,
  rad,
  rect,
  type House,
  type Rect,
  type Point,
  type Swing,
} from './architecture.ts'
import { isFridge, itemZ, type Item } from './project.ts'
const dot = (p: Point, q: Point) => p.x * q.x + p.y * q.y
const axis = (a: number) => ({ x: Math.cos(rad(a)), y: Math.sin(rad(a)) })
export function inside(p: Point, b: Rect) {
  const delta = { x: p.x - b.x, y: p.y - b.y }
  return (
    Math.abs(dot(delta, axis(b.a))) <= b.w / 2 + 0.001 &&
    Math.abs(dot(delta, axis(b.a + 90))) <= b.d / 2 + 0.001
  )
}
const extent = (r: Rect, v: Point) =>
  (r.w * Math.abs(dot(axis(r.a), v)) + r.d * Math.abs(dot(axis(r.a + 90), v))) / 2
// SAT interval overlap along a translation. The entry time is the clear travel in mm.
export function gap(a: Rect, b: Rect, direction?: number) {
  let enter = -Infinity,
    exit = Infinity
  for (const angle of [a.a, a.a + 90, b.a, b.a + 90]) {
    const v = axis(angle),
      delta = dot(b, v) - dot(a, v),
      limit = extent(a, v) + extent(b, v) - 0.0001
    const speed = direction === undefined ? 0 : dot(axis(direction), v)
    if (Math.abs(speed) < 1e-8) {
      if (Math.abs(delta) >= limit) return Infinity
      continue
    }
    const t = (delta - limit) / speed,
      u = (delta + limit) / speed
    enter = Math.max(enter, Math.min(t, u))
    exit = Math.min(exit, Math.max(t, u))
  }
  return enter < exit && exit > 0 ? Math.max(0, enter) : Infinity
}
export const intersects = (a: Rect, b: Rect) => gap(a, b) === 0
// Clip to the quarter plane at the hinge, then check nearest segment to the origin.
export function sweep(r: Rect, s: Swing) {
  let poly = corners(r).map((p) => {
    const v = { x: p.x - s.x, y: p.y - s.y }
    return { x: dot(v, axis(s.start)), y: dot(v, axis(s.end)) }
  })
  for (const key of ['x', 'y'] as const) {
    const out: Point[] = []
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length]
      if (p[key] >= 0) out.push(p)
      if (p[key] < 0 !== q[key] < 0) {
        const t = p[key] / (p[key] - q[key])
        out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t })
      }
    })
    poly = out
  }
  return poly.some((p, i) => {
    const q = poly[(i + 1) % poly.length],
      v = { x: q.x - p.x, y: q.y - p.y }
    const t = Math.max(0, Math.min(1, -dot(p, v) / (dot(v, v) || 1)))
    return Math.hypot(p.x + t * v.x, p.y + t * v.y) < s.r - 0.001
  })
}
export function envelope(f: Item) {
  return {
    ...f,
    ...offset(f, f.a, 0, (f.front - f.back) / 2),
    w: f.w + 2 * f.side,
    d: f.d + f.front + f.back,
  }
}
export const opening = (f: Item) => ({ ...f, ...offset(f, f.a, 0, (f.d + f.open) / 2), d: f.open })
export function fridgeDoors(f: Item) {
  return [-1, 1].map((i) => ({
    ...offset(f, f.a, (i * f.w) / 2, f.d / 2),
    r: f.open,
    start: f.a + (i === 1 ? 180 : 0),
    end: f.a + 90,
    id: f.id + i,
  }))
}
const obstructed = (f: Item, b: Rect) =>
  f.open > 0 &&
  (isFridge(f.kind) ? fridgeDoors(f).some((s) => sweep(b, s)) : intersects(opening(f), b))
export const atFloor = (p: Point, home: House) => home.rooms.some((r) => inside(p, r))
const zOverlap = (z1: number, h1: number, z2: number, h2: number) =>
  z1 < z2 + h2 - 0.5 && z2 < z1 + h1 - 0.5
export function supportHeight(f: Item, items: Item[], home: House) {
  let top = 0
  for (const b of home.solid) {
    if (b.h !== undefined && b.h < home.config.height && intersects(f, b) && b.h + f.h <= home.config.height)
      top = Math.max(top, Math.round(b.h))
  }
  for (const x of items) {
    if (x.id === f.id || x.kind === 'rug') continue
    const t = Math.round(itemZ(x) + x.h)
    if (intersects(f, x) && t > 0 && t + f.h <= home.config.height) top = Math.max(top, t)
  }
  return top
}
export function inspect(f: Item, items: Item[], home: House, precise = false) {
  const issues = new Set<string>()
  const fz = itemZ(f)
  const topZ = fz + f.h + f.top
  const other = items.filter((x) => x.id !== f.id && x.kind !== 'rug' && f.kind !== 'rug')
  const solidBlocks = home.solid.filter((b) => zOverlap(fz, f.h, 0, b.h ?? home.config.height))
  const otherBlocks = other.filter((b) => zOverlap(fz, f.h, itemZ(b), b.h))
  const blocks = [...solidBlocks, ...otherBlocks]
  if (![...corners(f), f].every((p) => atFloor(p, home))) issues.add('집 경계를 벗어났어요')
  if (topZ > home.config.height) issues.add('천장 높이 부족')
  const fridgeHead = home.parts.find((p) => p.id === 'bath-e.fridge-head')!
  if (intersects(f, fridgeHead) && topZ > fridgeHead.z) issues.add('냉장고장 높이 부족')
  if (solidBlocks.some((b) => intersects(f, b))) issues.add('벽 또는 고정 설비와 겹침')
  if (f.kind !== 'rug' && fz < home.config.doorTop && home.doors.some((s) => sweep(f, s)))
    issues.add('출입문 열림 간섭')
  if (
    f.kind !== 'rug' &&
    home.parts.some(
      (p) => p.role === 'header' && p !== fridgeHead && intersects(f, p) && p.z < topZ,
    )
  )
    issues.add('개구부 높이 부족')
  for (const b of otherBlocks) {
    if (intersects(f, b)) issues.add(b.name + '와 겹침')
    else if (intersects(envelope(b), f) || obstructed(b, f)) issues.add(b.name + ' 사용 공간 부족')
  }
  if ((f.side || f.back || f.front) && blocks.some((b) => intersects(envelope(f), b)))
    issues.add('설치 여유 부족')
  if (blocks.some((b) => obstructed(f, b)))
    issues.add(isFridge(f.kind) ? '냉장고 문 열림 간섭' : '앞쪽 개폐 공간 부족')
  const gaps = [180, 0, 270, 90].map((a) => {
    const mm = Math.min(...blocks.map((b) => gap(f, b, f.a + a)))
    return precise ? mm : Math.round(mm)
  })
  return { issues: [...issues], gaps }
}
export function snap(f: Item, step: number, home: House, stick: boolean) {
  const round = (n: number) => Math.round(n / (step || 1)) * (step || 1)
  const next = { ...f, x: round(f.x), y: round(f.y) }
  if (stick && f.a % 90 === 0) {
    for (const k of ['x', 'y'] as const) {
      const v = axis(k === 'x' ? 0 : 90),
        perp = axis(k === 'x' ? 90 : 0)
      let shift = 60
      for (const b of home.solid) {
        if (Math.abs(dot(b, perp) - dot(next, perp)) >= extent(next, perp) + extent(b, perp)) continue
        const delta = b[k] - next[k],
          diff = delta - Math.sign(delta) * (extent(b, v) + extent(next, v))
        if (Math.abs(diff) < Math.abs(shift)) shift = diff
      }
      if (Math.abs(shift) < 60) next[k] = Math.round((next[k] + shift) * 100) / 100
    }
  }
  return next
}
export function walkable(p: Point, home: House, items: Item[]) {
  const r = rect(p.x, p.y, 320, 320)
  return (
    corners(r).every((v) => atFloor(v, home)) &&
    !home.solid.some((b) => intersects(r, b)) &&
    !items.some((b) => b.kind !== 'rug' && intersects(r, b))
  )
}
// First-person camera walks freely past placed furniture & fixtures; only outer/room walls block it.
export function walkableCamera(p: Point, home: House) {
  const r = rect(p.x, p.y, 220, 220)
  return (
    corners(r).every((v) => atFloor(v, home)) &&
    !home.solid.some((b) => !(b.id in fixtureNames) && intersects(r, b))
  )
}
export function calcDrumDoorMaxAngle(f: Item, home: House, items: Item[]) {
  const fz = itemZ(f)
  const L = Math.round(f.w * 0.72)
  const hinge = offset(f, f.a, -L / 2, f.d / 2)
  const solidBlocks = home.solid.filter((b) => zOverlap(fz, f.h, 0, b.h ?? home.config.height))
  const otherBlocks = items.filter(
    (b) => b.id !== f.id && b.kind !== 'rug' && zOverlap(fz, f.h, itemZ(b), b.h),
  )
  const obstacles = [...solidBlocks, ...otherBlocks]
  let maxDeg = 15
  for (let deg = 15; deg <= 120; deg++) {
    const rayAngle = f.a + deg
    const mid = offset(hinge, rayAngle, L / 2, 0)
    const leaf = rect(mid.x, mid.y, L, 44, rayAngle)
    if (obstacles.some((b) => intersects(leaf, b))) break
    maxDeg = deg
  }
  return maxDeg
}
