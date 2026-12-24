import { corners, offset, type House, type Rect } from './architecture.ts'
import { inspect, intersects, snap } from './checks.ts'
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
// Preserve wall snaps and only align nearby parallel edges on the remaining axes.
export function align(f: Item, items: Item[], step: number, house: House, stick: boolean) {
  const p = snap(f, step, house, stick)
  if (!stick || f.a % 90 !== 0) return p
  const raw = snap(f, step, house, false)
  const width = (i: Item, k: 'x' | 'y') => ((i.a % 180 === 0) === (k === 'x') ? i.w : i.d) / 2
  const near = items.filter(
    (i) =>
      i.id !== f.id && i.a % 90 === 0 && itemZ(i) === itemZ(f) && !isRug(i.kind) && !isRug(f.kind),
  )
  for (const k of ['x', 'y'] as const) {
    if (p[k] !== raw[k]) continue
    const other = k === 'x' ? 'y' : 'x'
    let shift = 36
    for (const b of near) {
      if (Math.abs(p[other] - b[other]) - width(f, other) - width(b, other) > 900) continue
      for (const sign of [-1, 1]) {
        const diff = b[k] - p[k] + sign * (width(b, k) - width(f, k))
        if (Math.abs(diff) < Math.abs(shift)) shift = diff
      }
    }
    if (Math.abs(shift) >= 36) continue
    const candidate = { ...p, [k]: p[k] + shift }
    if (![...house.solid, ...near].some((b) => !intersects(p, b) && intersects(candidate, b)))
      p[k] += shift
  }
  return p
}
