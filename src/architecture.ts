import schema from '../model/apartment.schema.json' with { type: 'json' }
export const chains = schema.drawingChains
export const detail = schema.detail56A
export const defaults = { ...schema.grid, ...schema.assumed }
export type Config = typeof defaults
export function migrateConfig(config: Config, revision?: string) {
  if (revision) return config
  return {
    ...config,
    ensuite: config.ensuite === 2320 ? defaults.ensuite : config.ensuite,
    height:
      config.height === 2300 && Math.max(config.windowTop, config.doorTop) <= defaults.height
        ? defaults.height
        : config.height,
  }
}
// The dimension string across the window describes finished faces. Keep the
// original lower grid for layout coordinates and apply only its calibration delta.
export function masterClear(c: Config) {
  const m = detail.suite
  return (
    m.pier +
    m.window +
    m.end +
    (c.master - defaults.master) +
    (defaults.inside + defaults.outside - c.inside - c.outside) / 2
  )
}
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
    i = c.inside / 2,
    o = c.outside / 2,
    v = u + c.hall + c.inside,
    b = v + i + c.bed + o
  const { bedroom: bed, living, suite, kitchen: k } = detail
  const bedTop = v + i,
    bedEnd = b - o,
    slider = bedEnd + i,
    balconyEnd = slider + i + bed.balconyDepth,
    balconyAxis = balconyEnd + o,
    balconyLeft = c.west + (c.east - bed.balconyWidth) / 2,
    balconyRight = balconyLeft + bed.balconyWidth,
    suiteTop = u + i,
    suiteEnd = suiteTop + c.mainDepth,
    suiteLeft = l + i,
    suiteRight = suiteLeft + masterClear(c),
    reveal = suite.bathWall + suite.dressing + suite.cabinet - masterClear(defaults),
    storageRight = suiteRight + reveal,
    storageLeft = storageRight - suite.cabinet,
    bathRight = Math.min(suiteLeft + suite.bathWall, storageLeft - 680),
    dressingLeft = bathRight,
    dressingRight = storageLeft,
    livingEnd =
      bedEnd +
      (defaults.mainDepth + living.wall - suite.shared - defaults.hall - defaults.bed - defaults.inside),
    wallStart = livingEnd - living.wall,
    fridgeY = suiteTop - k.fridge - k.adjacent,
    counterBottom = suiteTop - k.aisle,
    counterRight = l - i,
    counterCorner = counterRight - 630
  // Resolve the two local dimension chains from their own wall faces.
  // The 80 mm difference at the dressing return is a small reveal.
  const bathAxis = bathRight - i
  const livingDoorStart = Math.max(suiteTop + 30, wallStart - 880)
  if (
    wallStart - livingDoorStart < 440 ||
    suiteEnd + o >= livingEnd ||
    storageRight - suiteRight > c.outside
  )
    throw Error('안방 문이나 수납 공간이 부족해요. 안방·침실·복도 치수를 확인하세요.')
  const X = warp([
    [0, 0],
    [2700, c.west],
    [5400, e],
    [5500, e + (c.living - c.kitchen) / 3],
    [5700, l - c.kitchen],
    [9100, l],
    [10600, bathAxis],
    [12500, suiteRight + o],
  ])
  const Y = warp([
    [0, 0],
    [2130, c.utility],
    [3630, u],
    [4780, v],
    [7780, b],
    [8180, livingEnd + o],
    [8700, balconyAxis],
  ])
  const suiteY = warp([
    [0, 0],
    [1310, u - i - c.ensuite - o],
    [3630, u],
    [7330, suiteEnd + o],
    [8180, livingEnd + o],
  ])
  const fridgeX = X(5500) + i
  const span = (x: number, y: number, right: number, bottom: number) =>
    rect((x + right) / 2, (y + bottom) / 2, right - x, bottom - y)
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
    let r = bounds(x, y, x2, y2, x >= 9100)
    if (id === 'balcony') r = span(balconyLeft - o, slider, balconyRight + o, balconyAxis)
    if (id === 'east') r = span(c.west, v, e, slider)
    if (id === 'dress') r = span(bathAxis, suiteY(2750), Math.max(suiteRight + o, storageRight), u)
    if (id === 'entry') r = span(0, u, o + bed.entryWall, v)
    if (id === 'hall') r = span(o + bed.entryWall, u, e, v)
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
    const along = hor ? X : ty
    let axis = hor ? ty(f) : X(f),
      start = along(lo) - th / 2,
      end = along(hi) + th / 2
    if (id === 'east-s') axis = slider
    if (id === 'balcony-w' || id === 'balcony-e') {
      axis = id === 'balcony-w' ? balconyLeft - o : balconyRight + o
      start = slider
    }
    if (id === 'balcony-s') {
      start = balconyLeft - c.outside
      end = balconyRight + c.outside
    }
    if (id === 'living-w') start = wallStart
    if (id === 'suite-w') end = suiteEnd + o
    if (id === 'return') start = suiteEnd + o
    if (id === 'bath-e') start = fridgeY - c.inside
    if (id === 'utility-s') end = X(5500)
    if (id === 'utility-e') end = fridgeY - c.inside
    if (id === 'ensuite-s') end = bathRight
    if (id === 'dressing') {
      start = bathRight
      end = storageRight + o
    }
    if (id === 'entry-cab') end = Y(3250)
    if (id === 'ensuite-e') end = u
    if (id === 'bed-divider') end = bedEnd
    if (id === 'entry-s') end = X(3200)
    if (id === 'west-s') end = c.west + i
    if (id === 'east-s') start = c.west - i

    if (id === 'master-s' || id === 'suite-n') start = l - i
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
      if (id === 'east' && b === suiteTop && storageRight > suiteRight) {
        const turn = suiteY(2750)
        line(key, 'wall', 'wall', a, turn, th, 0, H, true)
        line(key + '.inset', 'wall', 'wall', turn, b, th, 0, H, true, storageRight - suiteRight)
        return
      }
      line(key, 'wall', 'wall', a, b, th, 0, H, true)
      for (const s of [-1, 1]) {
        if (s === -1 && (id === 'suite-w' || id === 'return')) continue
        const height = id === 'living-w' && s === 1 ? living.base : 75
        line(key + '.base' + s, 'trim', 'trim', a, b, 12, 0, height, false, (s * th) / 2)
      }
    }
    let last = start
    for (const [type, left, right, hinge = 1, side = 1] of ops) {
      let a = along(left),
        b = along(right)
      const key = id + '.' + left,
        door = type === 'door'
      // Source keys stay stable so calibrated doorway IDs survive revisions.
      const centered = (mid: number, width: number) => {
        a = mid - width / 2
        b = mid + width / 2
      }
      if (id === 'west') {
        a = suiteTop + 80
        b = v - i - 80
      }
      if (id === 'living-s') centered((e + l) / 2, living.window)
      if (id === 'master-s') {
        a = suiteLeft + suite.pier
        b = a + suite.window
      }
      if (id === 'east' && left === 3850) {
        a = suiteTop
        b = a + suite.sideWindow
      }
      if (id === 'west-s') centered((o + c.west - i) / 2, bed.window)
      if (id === 'east-s') centered((c.west + e) / 2, bed.slider)
      if (id === 'balcony-s') centered((c.west + e) / 2, bed.slider)
      if (id === 'bed-divider') {
        a = bedTop + bed.entryDepth
        b = bedEnd
      }
      if (id === 'bed-n') {
        const first = left === 1860
        b = (first ? c.west : e) - i - 60
        a = Math.min((first ? o : c.west + i) + bed.entryWall, b - 550)
      }
      if (id === 'bath-s') {
        b = fridgeX - k.bathWall
        a = Math.max(X(3200) + o + 25, b - 680)
      }
      if (id === 'suite-w') {
        a = livingDoorStart
        b = wallStart
      }
      if (id === 'utility-e') {
        b = fridgeY - c.inside - 30
        a = Math.max(Y(700) + i + 30, b - 730)
      }
      if (id === 'dressing') {
        a = bathRight + 30
        b = storageLeft - 30
      }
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
      if (door && (b - a < 440 || a < last || b > end))
        throw Error(doorNames[key] + ' 문을 설치할 폭이 부족해요.')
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
    wall(last, end)
  }
  const cap = span(fridgeX, fridgeY - c.inside, fridgeX + k.depth, fridgeY)
  solid.push({ ...cap, id: 'fridge-end' })
  box('fridge-end', 'fixture', 'wall', cap.x, cap.y, cap.w, cap.d, 0, H)
  const niche = span(fridgeX, fridgeY, fridgeX + k.depth, suiteTop)
  box(
    'bath-e.fridge-head',
    'header',
    'cabinet',
    niche.x,
    niche.y,
    niche.w,
    niche.d,
    k.height,
    H - k.height,
  )
  box('fridge-joint', 'fixture', 'hardware', niche.x, fridgeY + k.fridge, niche.w, 4, 0, 2)
  for (const [id, kind, x, y, x2, y2, h0] of schema.fixed as [
    string,
    string,
    number,
    number,
    number,
    number,
    number,
  ][]) {
    let r = bounds(x, y, x2, y2, x >= 9100)
    const h = h0 === 2300 ? H : h0
    if (id === 'storage-core') r = span(X(950) + 12, Y(3250), o + bed.entryWall, u - i)
    if (id === 'counter-e') r = span(counterCorner, o, l - Math.max(i, o), counterBottom - 600)
    if (id === 'counter-n') r = span(X(5700) + i, o + 10, counterCorner, o + 625)
    if (id === 'counter-s')
      r = span(counterRight - k.peninsula, counterBottom - 600, counterRight, counterBottom)
    if (id === 'dress-storage') r = span(storageLeft, suiteY(2750) + i, storageRight, suiteTop - 20)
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
  const dimensions: { group: string; name: string; p: Point; q: Point; mm: number }[] = []
  function dim(group: string, name: string, x: number, y: number, x2: number, y2: number) {
    dimensions.push({
      group,
      name,
      p: { x, y },
      q: { x: x2, y: y2 },
      mm: Math.round(Math.hypot(x2 - x, y2 - y)),
    })
  }
  const entry = '침실 · 발코니',
    main = '안방 · 드레스룸',
    lounge = '거실',
    cook = '주방 · 욕실'
  for (const [index, mid] of [c.west / 2, (c.west + e) / 2].entries()) {
    const left = index ? c.west + i : o,
      right = index ? e - i : c.west - i
    const label = '침실 ' + (index + 1)
    const opening = parts.find((p) => p.id === (index ? 'east-s.3240.track' : 'west-s.680.track'))!
    const jamb = parts.find((p) => p.id === (index ? 'bed-n.4540.jamb0' : 'bed-n.1860.jamb0'))!
    dim(entry, label + ' 출입구 옆', left, bedTop + 150, jamb.x, bedTop + 150)
    dim(entry, label + ' 깊이', left + 190, bedTop, left + 190, bedEnd)
    dim(entry, label + ' 입구 쪽', right - 240, bedTop, right - 240, bedTop + bed.entryDepth)
    dim(entry, label + ' 안쪽', right - 240, bedTop + bed.entryDepth, right - 240, bedEnd)
    dim(
      entry,
      label + (index ? ' 발코니 문' : ' 창'),
      opening.x - opening.w / 2,
      bedEnd - 160,
      opening.x + opening.w / 2,
      bedEnd - 160,
    )
    if (index) dim(entry, '발코니 깊이', mid + 820, slider + i, mid + 820, balconyEnd)
  }
  dim(entry, '발코니 폭', balconyLeft, balconyEnd - 300, balconyRight, balconyEnd - 300)
  const artStart = parts.find((p) => p.id === 'suite-w.3810.jamb1')!.y
  dim(lounge, '소파 벽', e + i + 210, wallStart, e + i + 210, livingEnd)
  dim(lounge, '아트월', l - i - 210, artStart, l - i - 210, livingEnd)
  dim(
    lounge,
    '거실 창',
    (e + l - living.window) / 2,
    livingEnd - 150,
    (e + l + living.window) / 2,
    livingEnd - 150,
  )
  dim(main, '거실 쪽 벽', suiteLeft + 200, artStart, suiteLeft + 200, suiteEnd)
  dim(main, '측면 창', suiteRight - 160, suiteTop, suiteRight - 160, suiteTop + suite.sideWindow)
  dim(main, '측면 벽', suiteRight - 160, suiteTop + suite.sideWindow, suiteRight - 160, suiteEnd)
  const sillY = suiteEnd - 140
  dim(main, '창 옆 짧은 벽', suiteLeft, sillY, suiteLeft + suite.pier, sillY)
  dim(main, '안방 창', suiteLeft + suite.pier, sillY, suiteLeft + suite.pier + suite.window, sillY)
  dim(main, '창 옆 긴 벽', suiteLeft + suite.pier + suite.window, sillY, suiteRight, sillY)
  dim(main, '욕실 쪽 벽', suiteLeft, suiteTop + 310, bathRight, suiteTop + 310)
  dim(main, '욕실 벽 끝 구간', bathRight - suite.bathEnd, suiteTop - 200, bathRight, suiteTop - 200)
  dim(main, '드레스룸 입구', dressingLeft, suiteTop + 100, dressingRight, suiteTop + 100)
  dim(main, '붙박이장', storageLeft, suiteTop - 170, storageRight, suiteTop - 170)
  dim(cook, '냉장고장 깊이', fridgeX, suiteTop + 150, fridgeX + k.depth, suiteTop + 150)
  dim(cook, '냉장고 구간', fridgeX + 400, fridgeY, fridgeX + 400, fridgeY + k.fridge)
  dim(cook, '옆 구간', fridgeX + 400, fridgeY + k.fridge, fridgeX + 400, suiteTop)
  dim(cook, '조리대 끝 폭', counterRight - k.peninsula, counterBottom, counterRight, counterBottom)
  dim(cook, '주방 통로', counterRight - 240, counterBottom, counterRight - 240, suiteTop)
  const bathJamb = parts.find((p) => p.id === 'bath-s.3550.jamb1')!
  dim(cook, '공용 욕실 바깥 벽', bathJamb.x, suiteTop + 150, fridgeX, suiteTop + 150)

  if (mirrored) {
    // Reflect physical coordinates once, before rendering, picking or testing clearance.
    // Rectangles rotate around their local centre. Sweep angles are absolute rays.
    for (const obj of [...parts, ...rooms, ...solid]) {
      obj.x = w - obj.x
      obj.a = obj.a === 0 ? 0 : -obj.a
    }
    for (const d of dimensions) {
      d.p.x = w - d.p.x
      d.q.x = w - d.q.x
    }
    for (const hinge of doors) {
      hinge.x = w - hinge.x
      hinge.start = 180 - hinge.start
      hinge.end = 180 - hinge.end
    }
  }
  return { parts, rooms, solid, doors, widths, mirrored, config: c, w, d: balconyAxis, dimensions }
}
export type House = ReturnType<typeof build>
