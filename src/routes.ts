import { corners, type House, type Point, type Rect, type Room } from './architecture.ts'
import { inside, intersects, inspect } from './checks.ts'
import { isRug, itemZ, type Item } from './project.ts'
import { roomList } from './map-data.ts'

export type Route = {
  room: Room
  status: 'open' | 'fixed' | 'blocked'
  path: Point[]
  blockers: Item[]
}
export type Guide = { path: Point[]; targets: Item[]; label: string; warning: boolean }
const step = 50
// Rasterize the configuration space, checking rotated obstacles only in their bounding boxes.
export function routes(house: House, items: Item[], width: number): Route[] {
  const cols = Math.ceil(house.w / step),
    rows = Math.ceil(house.d / step)
  const length = cols * rows
  const point = (i: number) => ({ x: ((i % cols) + 0.5) * step, y: (Math.floor(i / cols) + 0.5) * step })
  const body = (i: number) => ({ ...point(i), w: width, d: width, a: 0 })
  const fixed = new Uint8Array(length)
  const occupied = new Uint8Array(length)
  const rooms = roomList(house)
  const entry = rooms.find((r) => r.id === 'entry')
  const floor = items.filter((f) => !isRug(f.kind) && itemZ(f) < 1800)
  function paint(r: Rect, grid: Uint8Array) {
    const pts = corners(r)
    const limits = (key: 'x' | 'y', max: number) => {
      const coords = pts.map((p) => p[key])
      return [
        Math.max(0, Math.floor((Math.min(...coords) - width / 2) / step)),
        Math.min(max, Math.ceil((Math.max(...coords) + width / 2) / step)),
      ]
    }
    const [x0, x1] = limits('x', cols),
      [y0, y1] = limits('y', rows)
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = y * cols + x
        if (!grid[i] && intersects(body(i), r)) grid[i] = 1
      }
  }
  for (const b of house.solid) paint(b, fixed)
  for (const f of floor) paint(f, occupied)
  // The apartment floor is a union of axis-aligned rooms. Don't cross voids outside its outline.
  const boxes = house.rooms.map((r) => [r.x - r.w / 2, r.y - r.d / 2, r.x + r.w / 2, r.y + r.d / 2])
  const onFloor = (p: Point) =>
    boxes.some((b) => p.x >= b[0] && p.y >= b[1] && p.x <= b[2] && p.y <= b[3])
  for (let i = 0; i < length; i++)
    if (!fixed[i] && (!onFloor(point(i)) || !corners(body(i)).every(onFloor))) fixed[i] = 1
  function nearest(r: Room, valid: (i: number) => boolean) {
    let best = -1,
      min = Infinity
    for (let i = 0; i < length; i++) {
      if (!valid(i)) continue
      const p = point(i),
        d = (p.x - r.x) ** 2 + (p.y - r.y) ** 2
      if (d < min && inside(p, r)) {
        best = i
        min = d
      }
    }
    return best
  }
  const start = entry ? nearest(entry, (i) => !fixed[i] && !occupied[i]) : -1
  const origin = start >= 0 ? start : entry ? nearest(entry, (i) => !fixed[i]) : -1
  function search(root: number, furnished: boolean) {
    const prev = new Int32Array(length).fill(-1)
    if (root < 0) return prev
    prev[root] = root
    const queue = [root]
    for (const i of queue) {
      for (const n of [i - cols, i + cols, i % cols ? i - 1 : -1, i % cols < cols - 1 ? i + 1 : -1]) {
        if (n < 0 || n >= length || prev[n] !== -1 || fixed[n] || (furnished && occupied[n])) continue
        prev[n] = i
        queue.push(n)
      }
    }
    return prev
  }
  const empty = search(origin, false),
    current = search(start, true)
  function trace(prev: Int32Array, end: number) {
    const cells: number[] = []
    for (let i = end; i >= 0; i = prev[i]) {
      cells.push(i)
      if (prev[i] === i) break
    }
    return cells.reverse()
  }
  return rooms
    .filter((r) => r !== entry)
    .map((room) => {
      const end = nearest(room, (i) => current[i] >= 0)
      if (end >= 0) return { room, status: 'open', path: trace(current, end).map(point), blockers: [] }
      const base = nearest(room, (i) => empty[i] >= 0)
      if (base < 0) return { room, status: 'fixed', path: [], blockers: [] }
      const cells = trace(empty, base)
      const blockers = floor.filter((f) => cells.some((i) => occupied[i] && intersects(body(i), f)))
      return { room, status: 'blocked', path: cells.map(point), blockers }
    })
}

export function auditItems(house: House, items: Item[]) {
  return items.flatMap((item) => {
    const { issues } = inspect(item, items, house)
    return issues.length ? [{ item, issues }] : []
  })
}
