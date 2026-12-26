import { corners, offset, type House, type Rect } from './architecture.ts'
import { gap, inspect, intersects, snap } from './checks.ts'
import { isRug, itemZ, type Item } from './project.ts'

export function isOutside(item: Rect, house: House) {
  return !house.rooms.some((r) => intersects(item, r))
}
export function stageOutside(item: Item, items: Item[], house: House): Item {
  const pts = corners({ ...item, x: 0, y: 0 })
  const hw = Math.max(...pts.map((p) => Math.abs(p.x)))
  const hd = Math.max(...pts.map((p) => Math.abs(p.y)))
  const gap = 360
  const startY = house.d + 920
  const maxRight = Math.max(house.w, hw * 2)
  const staged = items.filter((other) => other.id !== item.id && isOutside(other, house))
  const pad = (r: Rect, m: number): Rect => ({ ...r, w: r.w + m * 2, d: r.d + m * 2 })
  let rowTop = startY
  for (let row = 0; row < 40; row++) {
    let cursorX = 0
    let rowMaxBottom = rowTop + hd * 2
    while (cursorX + hw * 2 <= maxRight + 0.5 || cursorX === 0) {
      const candidate: Item = {
        ...item,
        x: Math.round(cursorX + hw),
        y: Math.round(rowTop + hd),
      }
      const padded = pad(candidate, gap / 2)
      const blocker = staged.find((other) => intersects(padded, other))
      if (!blocker && isOutside(candidate, house) && candidate.x <= 50000 && candidate.y <= 30000) {
        return candidate
      }
      if (blocker) {
        const bp = corners(blocker)
        cursorX = Math.max(cursorX + 100, Math.max(...bp.map((p) => p.x)) + gap)
        rowMaxBottom = Math.max(rowMaxBottom, Math.max(...bp.map((p) => p.y)))
      } else {
        cursorX += Math.max(hw * 2, 400) + gap
      }
    }
    rowTop = rowMaxBottom + gap
  }
  return { ...item, x: Math.round(hw), y: Math.round(startY + hd) }
}

export function members(items: Item[], f: Item, extra: string[] = []) {
  const ids = new Set([f.id, ...extra])
  const groups = new Set(items.filter((i) => ids.has(i.id) && i.groupId).map((i) => i.groupId))
  return items.filter((i) => ids.has(i.id) || (!!i.groupId && groups.has(i.groupId)))
}
export function transform(items: Item[], primary: Item, picked: Item[], patch: Partial<Item>) {
  const ids = new Set(picked.map((i) => i.id))
  const dx = (patch.x ?? primary.x) - primary.x,
    dy = (patch.y ?? primary.y) - primary.y
  const turn = (patch.a ?? primary.a) - primary.a
  const spatial =
    dx ||
    dy ||
    turn ||
    'z' in patch ||
    'flipped' in patch ||
    'w' in patch ||
    'd' in patch ||
    'h' in patch
  if (spatial && picked.some((i) => i.locked)) return
  const result = items.map((i) => {
    if (i.id === primary.id) return { ...i, ...patch }
    if (!ids.has(i.id) || !(turn || dx || dy)) return i
    const p = offset(primary, turn, i.x - primary.x, i.y - primary.y)
    return { ...i, x: p.x + dx, y: p.y + dy, a: turn ? (i.a + turn) % 360 : i.a }
  })
  if (result.some((i) => i.x < -30000 || i.x > 50000 || Math.abs(i.y) > 30000)) return
  return result
}
export function clearance(f: Item, items: Item[], house: House, side: number, mm: number) {
  const gaps = inspect(f, items, house, true).gaps
  if (!Number.isFinite(gaps[side]) || !Number.isInteger(mm) || mm < 0) return
  const delta = gaps[side] - mm - 0.0001
  if (-delta > gaps[side ^ 1]) return
  const next = offset(f, f.a + [180, 0, 270, 90][side], delta, 0)
  const p = { x: Math.round(next.x * 1e6) / 1e6, y: Math.round(next.y * 1e6) / 1e6 }
  const check = inspect({ ...f, ...p }, items, house)
  if (
    check.gaps[side] !== mm ||
    check.issues.some((issue) => issue.includes('겹침') || issue.includes('집 경계'))
  )
    return
  return p
}
type Axis = 'x' | 'y'
export type SnapLine = { p: Pick<Item, Axis>; q: Pick<Item, Axis>; label: string }
export function align(
  f: Item,
  items: Item[],
  step: number,
  house: House,
  stick: boolean,
  lines: SnapLine[] = [],
  fixed?: Axis,
  rotate = true,
) {
  const near = items.filter(
    (i) => i.id !== f.id && itemZ(i) === itemZ(f) && !isRug(i.kind) && !isRug(f.kind),
  )
  const obstacles = [...house.solid, ...near]
  const blocked = (a: Item, b: Item) => obstacles.some((o) => intersects(b, o) && !intersects(a, o))
  const a = Math.round(f.a / 90) * 90
  if (stick && rotate && !fixed && a !== f.a && Math.abs(a - f.a) <= 6) {
    const parallel = { ...f, a: a % 360 }
    const flush = snap(parallel, step, house, true)
    if (
      house.solid.some((b) => [0, 90, 180, 270].some((dir) => gap(flush, b, dir) < 0.01)) &&
      !blocked(f, flush)
    )
      f = parallel
  }
  const p = snap(f, step, house, stick)
  if (fixed) p[fixed] = f[fixed]
  if (!stick || f.a % 90 !== 0) return p
  const raw = snap(f, step, house, false)
  const half = (i: Rect, k: Axis) => ((i.a % 180 === 0) === (k === 'x') ? i.w : i.d) / 2
  for (const k of ['x', 'y'] as const) {
    if (k === fixed) continue
    const other = k === 'x' ? 'y' : 'x'
    const point = (v: number, t: number) => (k === 'x' ? { x: v, y: t } : { x: t, y: v })
    const edge = half(f, k)
    const wall = [-1, 1].find((sign) =>
      house.solid.some((b) => gap(p, b, (k === 'x' ? 0 : 90) + (sign < 0 ? 180 : 0)) < 0.01),
    )
    if (wall) {
      const v = p[k] + wall * edge
      lines.push({
        p: point(v, p[other] - half(p, other)),
        q: point(v, p[other] + half(p, other)),
        label: '밀착',
      })
      continue
    }
    if (p[k] !== raw[k]) continue
    let shift = 36,
      line: SnapLine | undefined,
      left = -Infinity,
      right = Infinity
    for (const b of near) {
      if (b.a % 90) continue
      const cross = Math.abs(p[other] - b[other]) - half(f, other) - half(b, other)
      const r = half(b, k)
      if (cross < 0) {
        if (b[k] + r <= p[k] - edge + 35) left = Math.max(left, b[k] + r)
        if (b[k] - r >= p[k] + edge - 35) right = Math.min(right, b[k] - r)
      }
      if (cross > 900 || Math.abs(p[k] - b[k]) - edge - r > 900) continue
      for (const sign of [0, -1, 1]) {
        const v = b[k] + sign * r,
          diff = v - p[k] - sign * edge
        if (Math.abs(diff) < Math.abs(shift)) {
          shift = diff
          line = { p: point(v, p[other]), q: point(v, b[other]), label: sign ? '끝선' : '중심' }
        }
      }
    }
    const mid = (left + right) / 2
    if (right - left >= 2 * edge && Math.abs(mid - p[k]) < 36) {
      shift = mid - p[k]
      line = {
        p: point(left, p[other]),
        q: point(right, p[other]),
        label: '양쪽 ' + Math.round(mid - left - edge) + ' mm',
      }
    }
    if (line && !blocked(p, { ...p, [k]: p[k] + shift })) {
      p[k] += shift
      lines.push(line)
    }
  }
  return p
}

// Keep the nearest fixed face on each local axis, otherwise retain the centre.
export function replacement(old: Item, model: Item, house: House, center = false): Item {
  const anchor = (angle: number, delta: number) => {
    if (center || !delta) return 0
    const distance = (dir: number) =>
      Math.min(...house.solid.filter((b) => (b.h ?? Infinity) > itemZ(old)).map((b) => gap(old, b, dir)))
    const lo = distance(angle + 180),
      hi = distance(angle)
    if (Math.min(lo, hi) > 150.001 || lo === hi) return 0
    return (lo < hi ? delta : -delta) / 2
  }
  const pos = offset(old, old.a, anchor(old.a, model.w - old.w), anchor(old.a + 90, model.d - old.d))
  return {
    ...model,
    x: pos.x,
    y: pos.y,
    id: old.id,
    a: old.a,
    z: old.z,
    groupId: old.groupId,
    flipped: old.flipped,
    locked: old.locked,
  }
}
export function fit(item: Item, items: Item[], house: House) {
  const { issues } = inspect(item, items, house)
  const blocked = issues.some((s) => /겹침$|^집 경계|높이 부족$/.test(s))
  return {
    issues,
    blocked,
    label: blocked ? '배치 불가' : issues.length ? '여유 확인' : '배치 가능',
    color: blocked ? '#c13939' : issues.length ? '#ac6200' : '#008360',
  }
}
