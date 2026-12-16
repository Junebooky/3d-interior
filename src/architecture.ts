import schema from '../model/apartment.schema.json' with { type: 'json' }
export const defaults = { ...schema.grid, ...schema.assumed }
export type Config = typeof defaults
export type Point = { x: number; y: number }
export type Rect = Point & { w: number; d: number; a: number }
export type Part = Rect & { id: string; role: string; mat: string; z: number; h: number; shape: string }
export type Swing = Point & { r: number; start: number; end: number; id: string }
export type Room = Rect & { id: string; name: string; mat: string }
export const rect = (x: number, y: number, w: number, d: number, a = 0): Rect => ({ x, y, w, d, a })
export const rad = (a: number) => (a * Math.PI) / 180
export const distance = (p: Point, q: Point) => Math.hypot(q.x - p.x, q.y - p.y)
export const offset = (p: Point, a: number, x: number, y: number) => ({
  x: p.x + x * Math.cos(rad(a)) - y * Math.sin(rad(a)),
  y: p.y + x * Math.sin(rad(a)) + y * Math.cos(rad(a)),
})
export const corners = (r: Rect) =>
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => offset(r, r.a, (i * r.w) / 2, (j * r.d) / 2))
export const limits: Record<keyof Config, [string, number, number]> = {
  west: ['침실 1 폭', 2300, 3400],
  east: ['침실 2 폭', 2300, 3400],
  living: ['거실 폭', 3150, 4650],
  master: ['안방 폭', 3000, 4200],
  bed: ['침실 깊이', 2600, 3900],
  mainDepth: ['안방 깊이', 3100, 4400],
  hall: ['복도 폭', 950, 1750],
  kitchen: ['주방 상단 폭', 3000, 3850],
  bath: ['욕실 깊이', 1450, 2000],
  ensuite: ['부부 욕실 깊이', 2100, 2850],
  utility: ['다용도실 구간', 1800, 2550],
  height: ['천장 높이', 2100, 3500],
  inside: ['내벽 두께', 70, 220],
  outside: ['외벽 두께', 100, 350],
  sill: ['일반 창 하단', 0, 1100],
  windowTop: ['창 상단', 1600, 2800],
  doorTop: ['문 높이', 1800, 2700],
}
export function validateConfig(c: Config) {
  for (const key of Object.keys(limits) as (keyof Config)[]) {
    const [name, min, max] = limits[key]
    if (!Number.isInteger(c[key]) || c[key] < min || c[key] > max)
      throw Error(name + ' 범위는 ' + min + '~' + max + ' mm예요.')
  }
  if (c.height < Math.max(c.windowTop, c.doorTop)) throw Error('천장이 창이나 문보다 낮아요.')
  if (c.living - c.kitchen < 120 || c.living - c.kitchen > 650)
    throw Error('거실과 주방 폭 차이를 120~650 mm로 맞춰 주세요.')
  if (c.mainDepth >= c.hall + c.bed + 400)
    throw Error('안방 깊이가 거실 외벽을 넘어가요. 침실과 복도 치수를 확인하세요.')
  if (c.utility + c.bath - c.ensuite < 800) throw Error('상단 구간이 너무 짧아요.')
}
function warp(points: number[][]) {
  return (n: number) => {
    const i = Math.max(
      1,
      points.findIndex(([v]) => n <= v),
    )
    const [a, x] = points[i - 1],
      [b, y] = points[i]
    return x + ((n - a) * (y - x)) / (b - a)
  }
}
export type DoorWidths = Record<string, number>
export const doorNames: Record<string, string> = {
  'west.3770': '현관',
  'bed-n.1860': '침실 1',
  'bed-n.4540': '침실 2',
  'bath-s.3550': '공용 욕실',
  'utility-e.1250': '다용도실',
  'suite-w.3810': '안방',
  'ensuite-e.2840': '부부 욕실',
}
export function build(c: Config = defaults, widths: DoorWidths = {}, mirrored = false) {
  if (
    !widths ||
    typeof widths !== 'object' ||
    Array.isArray(widths) ||
    Object.keys(widths).some((k) => !Object.hasOwn(doorNames, k))
  )
    throw Error('출입문 정보를 확인하세요.')
  validateConfig(c)
  const e = c.west + c.east,
    l = e + c.living,
    u = c.utility + c.bath,
    v = u + c.hall,
    b = v + c.bed
  const X = warp([
    [0, 0],
    [2700, c.west],
    [5400, e],
    [5500, e + (c.living - c.kitchen) / 3],
    [5700, l - c.kitchen],
    [9100, l],
    [12500, l + c.master],
  ])
  const Y = warp([
    [0, 0],
    [2130, c.utility],
    [3630, u],
    [4780, v],
    [7780, b],
    [8700, b + 920],
  ])
  const suiteY = warp([
    [0, 0],
    [1310, u - c.ensuite],
    [3630, u],
    [7330, u + c.mainDepth],
    [8180, b + 400],
  ])
  const parts: Part[] = [],
    solid: (Rect & { id: string })[] = [],
    doors: Swing[] = [],
    rooms: Room[] = []
  const box = (
    id: string,
    role: string,
    mat: string,
    x: number,
    y: number,
    w: number,
    d: number,
    z: number,
    h: number,
    a = 0,
    shape = 'box',
  ) => {
    if (w > 0 && d > 0 && h > 0) parts.push({ ...rect(x, y, w, d, a), id, role, mat, z, h, shape })
  }
  const bounds = (x: number, y: number, x2: number, y2: number, suite: boolean) => {
    const ty = suite ? suiteY : Y
    return rect((X(x) + X(x2)) / 2, (ty(y) + ty(y2)) / 2, X(x2) - X(x), ty(y2) - ty(y))
  }
  for (const [id, name, mat, x, y, x2, y2] of schema.rooms as [
    string,
    string,
    string,
    number,
    number,
    number,
    number,
  ][]) {
    const r = bounds(x, y, x2, y2, x >= 9100)
    rooms.push({ ...r, id, name, mat })
    box(id, 'floor', mat, r.x, r.y, r.w, r.d, -88, 88)
    box(id + '.lid', 'ceiling', 'ceiling', r.x, r.y, r.w, r.d, c.height, 80)
  }
  const H = c.height
  type Line = [
    string,
    string,
    number,
    number,
    number,
    number,
    [string, number, number, number?, number?][],
  ]
  for (const [id, dir, f, lo, hi, ext, ops] of schema.walls as Line[]) {
    const hor = dir === 'h',
      th = ext ? c.outside : c.inside
    const ty = (hor ? lo : f) >= 9100 || id === 'kitchen-e' ? suiteY : Y
    const axis = hor ? ty(f) : X(f),
      along = hor ? X : ty
    const line = (
      key: string,
      role: string,
      mat: string,
      a: number,
      b: number,
      t: number,
      z: number,
      h: number,
      blocked = false,
      shift = 0,
    ) => {
      const mid = (a + b) / 2,
        F = axis + shift
      const r = hor ? rect(mid, F, b - a, t) : rect(F, mid, t, b - a)
      box(key, role, mat, r.x, r.y, r.w, r.d, z, h)
      if (blocked) solid.push({ ...r, id: key })
    }
    let segment = 0
    const wall = (a: number, b: number) => {
      if (a >= b) return
      const key = id + '.segment' + segment++
      line(key, 'wall', 'wall', a, b, th, 0, H, true)
      for (const s of [-1, 1])
        line(key + '.base' + s, 'trim', 'trim', a, b, 12, 0, 75, false, (s * th) / 2)
    }
    let last = along(lo) - th / 2
    for (const [type, left, right, hinge = 1, side = 1] of ops) {
      let a = along(left),
        b = along(right)
      const key = id + '.' + left,
        door = type === 'door'
      // Opening widths are measured between jambs. Each jamb extends 20 mm inside.
      if (door && Object.hasOwn(widths, key)) {
        const width = widths[key]
        if (!Number.isInteger(width) || width < 400 || width > 1250)
          throw Error(doorNames[key] + ' 문틀 사이 폭은 400~1250 mm로 입력하세요.')
        if (hinge === 1) b = a + width + 40
        else a = b - width - 40
        const crossesHall = id === 'west' && (a < u + c.inside / 2 || b > v - c.inside / 2)
        const crossesDress = id === 'ensuite-e' && a < suiteY(2750) + c.inside / 2
        if (crossesHall || crossesDress || a < last + th || b > along(hi) - th / 2)
          throw Error(doorNames[key] + ' 문이 벽 구간을 벗어나요.')
      }
      wall(last, a)
      last = b
      const sill = type === 'high' ? 1120 : type === 'window' ? c.sill : 0,
        top = door ? c.doorTop : c.windowTop
      line(key + '.head', 'header', 'wall', a, b, th, top, H - top)
      line(key + '.sill', 'wall', 'wall', a, b, th, 0, sill)
      const interior = !ext && type === 'slider'
      if (!door) {
        line(key + '.track', 'frame', 'frame', a, b, th, sill, 40, !interior)
        line(key + '.rail', 'frame', 'frame', a, b, th, top - 42, 42)
        const n = b - a > 2200 ? 3 : 2
        for (let k = 0; k < n; k++) {
          const x = a + ((b - a) * k) / n,
            y = a + ((b - a) * (k + 1)) / n
          line(
            key + '.glass' + k,
            interior ? 'slider' : 'glass',
            'glass',
            x,
            y,
            12,
            sill + 30,
            top - sill - 62,
            false,
            k % 2 ? 14 : -14,
          )
          if (k)
            line(
              key + '.mullion' + k,
              interior ? 'slider' : 'frame',
              'frame',
              x - 19,
              x + 19,
              64,
              sill,
              top - sill,
            )
        }
      } else {
        const h = hinge === 1 ? a : b,
          R = b - a
        const s = {
          id: key,
          x: hor ? h : axis,
          y: hor ? axis : h,
          r: R,
          start: hor ? (hinge === 1 ? 0 : 180) : hinge * 90,
          end: hor ? side * 90 : side === 1 ? 0 : 180,
        }
        if (s.end - s.start > 180) s.end -= 360
        if (s.start - s.end > 180) s.end += 360
        doors.push(s)
        const p = offset(s, s.end, R / 2, 0)
        box(key + '.leaf', 'door', ext ? 'metal' : 'walnut', p.x, p.y, R - 12, 38, 12, top - 18, s.end)
        const knob = offset(s, s.end, R - 95, 0)
        box(key + '.handle', 'door', 'hardware', knob.x, knob.y, 110, 104, 960, 32, s.end)
      }
      for (const [j, x] of [a, b].entries())
        line(
          key + '.jamb' + j,
          'frame',
          door ? 'walnut' : 'frame',
          x - 20,
          x + 20,
          th + 18,
          sill,
          top - sill,
          true,
        )
    }
    wall(last, along(hi) + th / 2)
  }
  for (const [id, kind, x, y, x2, y2, h0] of schema.fixed as [
    string,
    string,
    number,
    number,
    number,
    number,
    number,
  ][]) {
    const r = bounds(x, y, x2, y2, x >= 9100),
      h = h0 === 2300 ? H : h0
    solid.push({ ...r, id })
    const add = (
      key: string,
      mat: string,
      dx: number,
      dy: number,
      w: number,
      d: number,
      z: number,
      h: number,
      shape = 'box',
    ) => box(id + '.' + key, 'fixture', mat, r.x + dx, r.y + dy, w, d, z, h, 0, shape)
    const { w, d } = r
    if (kind === 'counter') {
      add('plinth', 'charcoal', 0, 0, w - 65, d - 65, 0, 100)
      add('cabinet', 'cabinet', 0, 0, w - 12, d - 12, 100, h - 140)
      add('slab', 'stone', 0, 0, w, d, h - 40, 40)
      const vert = id === 'counter-e',
        n = Math.round((vert ? d : w) / 535)
      for (let i = 0; i < n; i++)
        add(
          'front' + i,
          'cabinet',
          vert ? -w / 2 + 6 : w * ((i + 0.5) / n - 0.5),
          vert ? d * ((i + 0.5) / n - 0.5) : d / 2 - 6,
          vert ? 20 : w / n - 7,
          vert ? d / n - 7 : 20,
          106,
          h - 158,
        )
      if (id === 'counter-n') {
        add('sink', 'hardware', 0, 30, 770, 442, h, 10)
        add('bowl', 'steel', 0, 30, 704, 392, h + 10, 8)
        add('drain', 'charcoal', 0, 65, 65, 65, h + 18, 4, 'round')
        add('tap', 'hardware', 0, -228, 35, 35, h, 282, 'round')
        add('spout', 'hardware', 0, -137, 35, 205, h + 248, 35)
      } else if (vert) {
        add('range', 'charcoal', -10, 0, 442, 590, h, 10)
        for (let i = 0; i < 3; i++)
          add('ring' + i, 'steel', i === 0 ? -75 : 68, (i - 1) * 177, 146, 146, h + 10, 6, 'round')
      }
    } else if (kind === 'tub' || kind === 'basin') {
      add('base', 'china', 0, 0, w - 26, d - 26, 0, h - 100)
      add('recess', 'pale', 0, 0, w - 65, d - 65, h - 100, 36)
      for (const i of [-1, 1]) {
        add('side' + i, 'china', (w / 2 - 30) * i, 0, 60, d, h - 100, 100)
        add('end' + i, 'china', 0, (d / 2 - 30) * i, w - 120, 60, h - 100, 100)
      }
      add('tap', 'hardware', 0, -d / 2 + 38, 42, 84, h, 125)
    } else if (kind.startsWith('wc')) {
      const side = kind === 'wcSide'
      add(
        'seat',
        'china',
        side ? 62 : 0,
        side ? 0 : 62,
        side ? w - 125 : w,
        side ? d : d - 125,
        0,
        h,
        'round',
      )
      add(
        'lid',
        'china',
        side ? 62 : 0,
        side ? 0 : 62,
        side ? w - 120 : w + 6,
        side ? d + 6 : d - 120,
        h + 6,
        32,
        'round',
      )
      add(
        'tank',
        'china',
        side ? -w / 2 + 80 : 0,
        side ? 0 : -d / 2 + 80,
        side ? 160 : w,
        side ? d : 160,
        0,
        740,
      )
    } else add('core', kind === 'shaft' ? 'wall' : 'cabinet', 0, 0, w, d, 0, h)
  }
  const w = l + c.master
  if (mirrored) {
    // Reflect physical coordinates once, before rendering, picking or testing clearance.
    // Rectangles rotate around their local centre. Sweep angles are absolute rays.
    for (const obj of [...parts, ...rooms, ...solid]) {
      obj.x = w - obj.x
      obj.a = obj.a === 0 ? 0 : -obj.a
    }
    for (const hinge of doors) {
      hinge.x = w - hinge.x
      hinge.start = 180 - hinge.start
      hinge.end = 180 - hinge.end
    }
  }
  return { parts, rooms, solid, doors, widths, mirrored, config: c, w, d: b + 920 }
}
export type House = ReturnType<typeof build>
