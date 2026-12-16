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
export type Part = Rect & {
  id: string
  role: string
  mat: string
  z: number
  h: number
  shape: string
  owner?: string
  color?: string
}
export type Swing = Point & { r: number; start: number; end: number; id: string; ext?: boolean }
export type BayCover = { x: number; y: number; width: number; topZ: number; bottomZ: number }
export type Room = Rect & { id: string; name: string; mat: string }
export type BuiltInMode = 'glass' | 'wall' | 'open'
export type BuiltInEdit = {
  name?: string
  dx?: number
  dy?: number
  w?: number
  d?: number
  h?: number
  a?: number
  color?: string
  hidden?: boolean
  mode?: BuiltInMode
}
export type BuiltIn = Rect & {
  id: string
  kind: 'fixture' | 'partition'
  name: string
  h: number
  baseX: number
  baseY: number
  baseW: number
  baseD: number
  baseH: number
  defaultColor: string
  color: string
  hidden: boolean
  mode?: BuiltInMode
  axis?: 'h' | 'v'
  edited: boolean
}
export const fixtureNames: Record<string, string> = {
  'main-wc': '공용 욕실 변기',
  'main-basin': '공용 욕실 세면대',
  'main-tub': '공용 욕실 욕조',
  'en-wc': '부부 욕실 변기',
  'en-basin': '부부 욕실 세면대',
  'dress-storage': '드레스룸 화장대',
  'counter-n': '주방 싱크대',
  'counter-e': '주방 조리대',
  'counter-s': '주방 아일랜드',
  'storage-core': '현관 신발장',
  'pantry-shelf-n': '현관 팬트리 상단 수납장',
  'pantry-shelf-e': '현관 팬트리 측면 수납장',
  'bedding-pantry-n': '침구 팬트리 상단 선반',
  'bedding-pantry-w': '침구 팬트리 좌측 선반',
  'bedding-pantry-e': '침구 팬트리 우측 선반',
  'closet-pantry-n': '드레스룸 팬트리 상단 선반',
  'closet-pantry-w': '드레스룸 팬트리 좌측 선반',
  'closet-pantry-e': '드레스룸 팬트리 우측 선반',
  'utility-core': '다용도실 설비 기둥',
  'fridge-divider': '냉장고장 칸막이',
  'fridge-side': '냉장고장 측판',
}
export const partitionNames: Record<string, string> = {
  'bed-divider.4950': '침실 유리벽',
  'east-s.3240': '침실 2 발코니 유리문',
  'dressing.11140': '드레스룸 유리문',
  'entry-s.210': '현관 수납 유리문',
  'entry-s.2040': '팬트리 유리문',
  'utility-divider.850': '다용도실 유리문',
  'utility-inner.5120': '보조 발코니 유리문',
}
export const builtInNames: Record<string, string> = { ...partitionNames, ...fixtureNames }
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
export function build(
  c: Config = defaults,
  widths: DoorWidths = {},
  mirrored = false,
  builtIns: Record<string, BuiltInEdit> = {},
) {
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
    solid: (Rect & { id: string; h?: number })[] = [],
    doors: Swing[] = [],
    rooms: Room[] = [],
    builtInList: BuiltIn[] = []
  const sign = mirrored ? -1 : 1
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
    owner?: string,
    color?: string,
  ) => {
    if (w > 0 && d > 0 && h > 0) {
      const part: Part = { ...rect(x, y, w, d, a), id, role, mat, z, h, shape }
      if (owner) part.owner = owner
      if (color) part.color = color
      parts.push(part)
    }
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
    const floorMat = id === 'pantry' || id === 'closet' ? 'tile' : mat
    rooms.push({ ...r, id, name, mat: floorMat })
    box(id, 'floor', floorMat, r.x, r.y, r.w, r.d, -88, 88)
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
      owner?: string,
      color?: string,
    ) => {
      const mid = (a + b) / 2,
        F = axis + shift
      const r = hor ? rect(mid, F, b - a, t) : rect(F, mid, t, b - a)
      box(key, role, mat, r.x, r.y, r.w, r.d, z, h, 0, 'box', owner, color)
      if (blocked) solid.push({ ...r, id: key, h: z + h })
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
      const shoeL = X(950) + 12,
        shoeR = o + bed.entryWall
      if (id === 'entry-s' && a < shoeR && b > shoeL && !builtIns['storage-core']?.hidden) {
        const drawPart = (subKey: string, sa: number, sb: number) => {
          line(subKey, 'wall', 'wall', sa, sb, th, 0, H, true)
          for (const s of [-1, 1]) line(subKey + '.base' + s, 'trim', 'trim', sa, sb, 12, 0, 75, false, (s * th) / 2)
        }
        if (a < shoeL) drawPart(key + '.left', a, shoeL)
        if (shoeR < b) drawPart(key + '.right', shoeR, b)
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
      if (Object.hasOwn(partitionNames, key)) {
        const baseA = a,
          baseB = b,
          baseLen = baseB - baseA,
          baseMid = (baseA + baseB) / 2,
          baseTop = c.windowTop,
          baseTh = th
        const edit = builtIns[key]
        const mode: BuiltInMode = edit?.hidden ? 'open' : (edit?.mode ?? 'glass')
        const spanLen = edit ? Math.max(200, Math.min(end - start, edit.w ?? baseLen)) : baseLen
        const partTh = edit ? Math.max(20, Math.min(600, edit.d ?? baseTh)) : baseTh
        const partTop = edit ? Math.max(200, Math.min(H, edit.h ?? baseTop)) : baseTop
        const shiftAlong = hor ? (edit?.dx ?? 0) * sign : (edit?.dy ?? 0)
        const shiftPerp = hor ? (edit?.dy ?? 0) : (edit?.dx ?? 0) * sign
        if (edit) {
          const minStart = Math.max(last, start)
          const maxEnd = end
          const targetMid = Math.max(
            minStart + spanLen / 2,
            Math.min(maxEnd - spanLen / 2, baseMid + shiftAlong),
          )
          a = Math.max(minStart, targetMid - spanLen / 2)
          b = Math.min(maxEnd, targetMid + spanLen / 2)
        }
        const defaultColor = mode === 'wall' ? '#f7f5ef' : '#fafafa'
        builtInList.push({
          ...rect(
            hor ? (a + b) / 2 : axis + shiftPerp,
            hor ? axis + shiftPerp : (a + b) / 2,
            hor ? b - a : partTh,
            hor ? partTh : b - a,
          ),
          id: key,
          kind: 'partition',
          name: edit?.name || partitionNames[key],
          h: partTop,
          baseX: hor ? baseMid : axis,
          baseY: hor ? axis : baseMid,
          baseW: hor ? baseLen : baseTh,
          baseD: hor ? baseTh : baseLen,
          baseH: baseTop,
          defaultColor,
          color: edit?.color ?? defaultColor,
          hidden: mode === 'open',
          mode,
          axis: hor ? 'h' : 'v',
          edited: !!edit,
        })
        wall(last, a)
        last = b
        if (mode === 'open') continue
        if (mode === 'wall') {
          line(key + '.solidwall', 'wall', 'wall', a, b, partTh, 0, partTop, true, shiftPerp, key, edit?.color)
          if (partTop < H) line(key + '.head', 'header', 'wall', a, b, partTh, partTop, H - partTop, false, shiftPerp, key)
          continue
        }
        if (partTop < H) line(key + '.head', 'header', 'wall', a, b, partTh, partTop, H - partTop, false, shiftPerp, key)
        const interior = !ext && type === 'slider'
        line(key + '.track', 'frame', 'frame', a, b, partTh, 0, 40, !interior, shiftPerp, key, edit?.color)
        line(key + '.rail', 'frame', 'frame', a, b, partTh, partTop - 42, 42, false, shiftPerp, key, edit?.color)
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
            30,
            partTop - 62,
            false,
            shiftPerp + (k % 2 ? 14 : -14),
            key,
          )
          if (k)
            line(
              key + '.mullion' + k,
              interior ? 'slider' : 'frame',
              'frame',
              x - 19,
              x + 19,
              Math.min(64, partTh),
              0,
              partTop,
              false,
              shiftPerp,
              key,
              edit?.color,
            )
        }
        for (const [j, x] of [a, b].entries())
          line(
            key + '.jamb' + j,
            'frame',
            'frame',
            x - 20,
            x + 20,
            partTh + 18,
            0,
            partTop,
            true,
            shiftPerp,
            key,
            edit?.color,
          )
        continue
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
        const s: Swing = {
          id: key,
          x: hor ? h : axis,
          y: hor ? axis : h,
          r: R,
          start: hor ? (hinge === 1 ? 0 : 180) : hinge * 90,
          end: hor ? side * 90 : side === 1 ? 0 : 180,
          ext: !!ext,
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
  const dressWall = span(storageLeft, u - i, storageRight, u + i)
  solid.push({ ...dressWall, id: 'dress-wall', h: H })
  box('dress-wall', 'wall', 'wall', dressWall.x, dressWall.y, dressWall.w, dressWall.d, 0, H)
  for (const s of [-1, 1])
    box(
      'dress-wall.base' + s,
      'trim',
      'trim',
      dressWall.x,
      dressWall.y + s * i,
      dressWall.w,
      12,
      0,
      75,
    )
  const cap = span(fridgeX, fridgeY - c.inside, fridgeX + k.depth, fridgeY)
  solid.push({ ...cap, id: 'fridge-end', h: H })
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
  const addSimpleBuiltIn = (
    id: string,
    r: Rect,
    baseH: number,
    mat: string,
    defaultColor: string,
  ) => {
    const edit = builtIns[id]
    const hidden = !!edit?.hidden
    const w = Math.max(20, edit?.w ?? r.w)
    const d = Math.max(20, edit?.d ?? r.d)
    const h = Math.max(50, edit?.h ?? baseH)
    const a = (edit?.a ?? 0) * sign
    const resolved = rect(r.x + (edit?.dx ?? 0) * sign, r.y + (edit?.dy ?? 0), w, d, a)
    builtInList.push({
      ...resolved,
      id,
      kind: 'fixture',
      name: edit?.name || fixtureNames[id],
      h,
      baseX: r.x,
      baseY: r.y,
      baseW: r.w,
      baseD: r.d,
      baseH,
      defaultColor,
      color: edit?.color ?? defaultColor,
      hidden,
      edited: !!edit,
    })
    if (hidden) return
    solid.push({ ...resolved, id, h })
    box(id, 'fixture', mat, resolved.x, resolved.y, resolved.w, resolved.d, 0, h, resolved.a, 'box', id, edit?.color)
  }
  addSimpleBuiltIn(
    'fridge-divider',
    span(fridgeX, fridgeY + k.fridge - 11, fridgeX + k.depth, fridgeY + k.fridge + 11),
    k.height,
    'frame',
    '#fafafa',
  )
  addSimpleBuiltIn(
    'fridge-side',
    span(fridgeX, suiteTop - 28, fridgeX + k.depth, suiteTop),
    H,
    'charcoal',
    '#343839',
  )
  type PantryContent = 'none' | 'luggage' | 'duvets' | 'pillows'
  const addPantryShelf = (
    id: string,
    r: Rect,
    face: 's' | 'w' | 'e',
    opts?: { openBack?: boolean; shelfZs?: number[]; content?: PantryContent },
  ) => {
    const edit = builtIns[id]
    const hidden = !!edit?.hidden
    const w = Math.max(80, edit?.w ?? r.w)
    const d = Math.max(80, edit?.d ?? r.d)
    const h = Math.max(200, edit?.h ?? 2150)
    const a = (edit?.a ?? 0) * sign
    const resolved = rect(r.x + (edit?.dx ?? 0) * sign, r.y + (edit?.dy ?? 0), w, d, a)
    builtInList.push({
      ...resolved,
      id,
      kind: 'fixture',
      name: edit?.name || fixtureNames[id],
      h,
      baseX: r.x,
      baseY: r.y,
      baseW: r.w,
      baseD: r.d,
      baseH: 2150,
      defaultColor: '#f7f7f5',
      color: edit?.color ?? '#f7f7f5',
      hidden,
      edited: !!edit,
    })
    if (hidden) return
    solid.push({ ...resolved, id, h })
    const pAdd = (
      key: string,
      mat: string,
      dx: number,
      dy: number,
      pw: number,
      pd: number,
      z: number,
      ph: number,
      shape = 'box',
      customColor?: string,
    ) => {
      const pt = offset(resolved, resolved.a, dx, dy)
      const color =
        customColor ?? (edit?.color && mat === 'frame' ? edit.color : mat === 'frame' ? '#f7f7f5' : undefined)
      box(id + '.' + key, 'fixture', mat, pt.x, pt.y, pw, pd, z, ph, resolved.a, shape, id, color)
    }
    const shelves = opts?.shelfZs ?? [260, 620, 980, 1340, 1700]
    const content = opts?.content ?? 'none'
    const shelfCol = '#f7f7f5'
    if (face === 's') {
      if (!opts?.openBack) pAdd('back', 'frame', 0, -d / 2 + 11, w, 22, 0, h)
      for (const s of [-1, 1]) pAdd('side' + s, 'frame', s * (w / 2 - 12), 0, 24, d, 0, h)
      if (w > 900) pAdd('mid', 'frame', 0, 0, 22, d, 0, h)
      for (const z of shelves)
        if (z + 24 < h) pAdd('shelf' + z, 'frame', 0, 0, Math.max(20, w - 48), d, z, 24, 'box', shelfCol)
      if (h > 1780) pAdd('upper', 'frame', 0, 0, w, d, Math.max(shelves.at(-1)! + 24, 1764), h - Math.max(shelves.at(-1)! + 24, 1764))
    } else {
      const backX = face === 'w' ? w / 2 - 11 : -w / 2 + 11
      if (!opts?.openBack) pAdd('back', 'frame', backX, 0, 22, d, 0, h)
      for (const s of [-1, 1]) pAdd('side' + s, 'frame', 0, s * (d / 2 - 12), w, 24, 0, h)
      for (const z of shelves)
        if (z + 24 < h) pAdd('shelf' + z, 'frame', 0, 0, w, Math.max(20, d - 48), z, 24, 'box', shelfCol)
      if (h > 1780) pAdd('upper', 'frame', 0, 0, w, d, Math.max(shelves.at(-1)! + 24, 1764), h - Math.max(shelves.at(-1)! + 24, 1764))
    }
    if (content === 'luggage' && h > 640) {
      const bags: [number, number, number, number, string][] = [
        [-Math.min(340, w * 0.27), 360, 250, 560, '#2f3e52'],
        [-Math.min(720, w * 0.14) + Math.min(340, w * 0.27) * 0.5, 310, 220, 490, '#c6bfb5'],
      ]
      for (const [bi, [bx, bw, bd, bh, bcol]] of bags.entries()) {
        pAdd(`luggage${bi}.body`, 'charcoal', bx, 10, bw, bd, 38, bh, 'box', bcol)
        pAdd(`luggage${bi}.handle`, 'hardware', bx, -bd * 0.15, 110, 24, 38 + bh, 75)
        for (const wx of [-1, 1])
          for (const wy of [-1, 1])
            pAdd(`luggage${bi}.wheel${wx}${wy}`, 'charcoal', bx + wx * (bw * 0.36), 10 + wy * (bd * 0.34), 30, 30, 0, 38, 'round')
      }
    } else if (content === 'duvets') {
      const colors = ['#f4eee2', '#cfd6dc', '#dfd2be', '#e0cbc4']
      const spanAxis = face === 's' ? w - 80 : d - 80
      for (const [si, sz] of shelves.slice(0, 4).entries()) {
        if (sz + 240 >= h) continue
        const n = spanAxis > 1000 ? 3 : 2
        for (let k = 0; k < n; k++) {
          const offsetPos = ((k + 0.5) / n - 0.5) * spanAxis
          const px = face === 's' ? offsetPos : 0
          const py = face === 's' ? 0 : offsetPos
          const pw = face === 's' ? Math.min(420, spanAxis / n - 30) : Math.max(40, w - 46)
          const pd = face === 's' ? Math.max(40, d - 46) : Math.min(340, spanAxis / n - 30)
          pAdd(`duvet${si}_${k}`, 'cabinet', px, py, pw, pd, sz + 26, 195, 'box', colors[(si + k) % colors.length])
        }
      }
    } else if (content === 'pillows') {
      const colors = ['#faf9f5', '#e8dfd1', '#dde4ea']
      for (const [si, sz] of shelves.slice(0, 4).entries()) {
        if (sz + 210 >= h) continue
        for (const stack of [0, 1])
          pAdd(
            `pillow${si}_${stack}`,
            'cabinet',
            0,
            0,
            Math.max(40, w - 50),
            Math.max(60, d - 80),
            sz + 26 + stack * 92,
            82,
            'box',
            colors[(si + stack) % colors.length],
          )
      }
    }
  }
  // 1) 현관 팬트리 (storage: 캐리어 + 우산 ㄱ자)
  addPantryShelf(
    'pantry-shelf-n',
    span(o, Y(2320) + o + 10, X(1400) - i, Y(2320) + o + 340),
    's',
    { openBack: true, shelfZs: [660, 1020, 1380, 1740], content: 'luggage' },
  )
  addPantryShelf(
    'pantry-shelf-e',
    span(X(950) + 12, Y(2320) + o + 340, X(1400) - i, Y(3250)),
    'w',
  )
  // 2) 침구류 팬트리 (pantry: ㄷ자 + 겨울 이불 · 베개)
  addPantryShelf(
    'bedding-pantry-n',
    span(X(1400) + i, Y(2320) + o + 10, X(3200) - o, Y(2320) + o + 340),
    's',
    { openBack: true, content: 'duvets' },
  )
  addPantryShelf(
    'bedding-pantry-w',
    span(X(1400) + i, Y(2320) + o + 340, o + bed.entryWall, Y(3250)),
    'e',
    { content: 'pillows' },
  )
  addPantryShelf(
    'bedding-pantry-e',
    span(X(3200) - o - 310, Y(2320) + o + 340, X(3200) - o, u - i - 10),
    'w',
    { content: 'duvets' },
  )
  // 3) 드레스룸 위 팬트리 (closet: 빈 ㄷ자)
  addPantryShelf(
    'closet-pantry-n',
    span(bathRight, suiteY(1310) + o, suiteRight, suiteY(1310) + o + 350),
    's',
  )
  addPantryShelf(
    'closet-pantry-w',
    span(bathRight, suiteY(1310) + o + 350, bathRight + 350, suiteY(2750) - i - 10),
    'e',
  )
  addPantryShelf(
    'closet-pantry-e',
    span(suiteRight - 350, suiteY(1310) + o + 350, suiteRight, suiteY(2750) - i - 10),
    'w',
    { openBack: true },
  )
  const bayTop = fridgeY + k.fridge + 11
  const bayBottom = suiteTop - 28
  const bayCover: BayCover = {
    x: fridgeX + k.depth - 14,
    y: (bayTop + bayBottom) / 2,
    width: Math.max(200, bayBottom - bayTop),
    topZ: k.height - 16,
    bottomZ: 24,
  }
  if (H > k.height) {
    const upperH = H - k.height
    const upperNiche = span(fridgeX, fridgeY, fridgeX + k.depth, suiteTop - 28)
    const trimH = Math.min(24, upperH)
    if (upperH > trimH)
      box(
        'fridge-upper.box',
        'fixture',
        'frame',
        upperNiche.x,
        upperNiche.y,
        upperNiche.w,
        upperNiche.d,
        k.height,
        upperH - trimH,
      )
    box(
      'fridge-upper.trim',
      'fixture',
      'charcoal',
      upperNiche.x,
      upperNiche.y,
      upperNiche.w,
      upperNiche.d,
      H - trimH,
      trimH,
    )
    box(
      'fridge-upper.seam',
      'fixture',
      'charcoal',
      fridgeX + k.depth - 4,
      fridgeY + k.fridge,
      8,
      8,
      k.height,
      upperH,
    )
    for (const [idx, zOff] of [28, 54].entries()) {
      if (upperH > zOff + 14)
        box(
          'fridge-upper.vent' + idx,
          'fixture',
          'charcoal',
          fridgeX + k.depth - 4,
          upperNiche.y,
          8,
          upperNiche.d - 80,
          k.height + zOff,
          10,
        )
    }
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
    let r = bounds(x, y, x2, y2, x >= 9100)
    const baseH = h0 === 2300 ? H : h0
    if (id === 'storage-core') r = span(X(950) + 12, Y(3250), o + bed.entryWall, u + i / 2)
    if (id === 'counter-e') r = span(counterCorner, o, l - Math.max(i, o), counterBottom - 600)
    if (id === 'counter-n') r = span(X(5700) + i, o + 10, counterCorner, o + 625)
    if (id === 'counter-s')
      r = span(counterRight - k.peninsula, counterBottom - 600, counterRight, counterBottom)
    if (id === 'dress-storage') r = span(storageRight - 500, suiteY(2750) + i, storageRight, u - i)
    const edit = builtIns[id]
    const hidden = !!edit?.hidden
    const w = Math.max(80, edit?.w ?? r.w)
    const d = Math.max(80, edit?.d ?? r.d)
    const h = Math.max(50, edit?.h ?? (id === 'dress-storage' ? 1950 : baseH))
    const a = (edit?.a ?? 0) * sign
    const resolved = rect(r.x + (edit?.dx ?? 0) * sign, r.y + (edit?.dy ?? 0), w, d, a)
    const defaultColor =
      id === 'dress-storage'
        ? '#ffffff'
        : kind === 'shaft'
          ? '#f7f5ef'
          : kind === 'tub' || kind === 'basin' || kind.startsWith('wc')
            ? '#fffefc'
            : '#817c72'
    builtInList.push({
      ...resolved,
      id,
      kind: 'fixture',
      name: edit?.name || fixtureNames[id],
      h,
      baseX: r.x,
      baseY: r.y,
      baseW: r.w,
      baseD: r.d,
      baseH: id === 'dress-storage' ? 1950 : baseH,
      defaultColor,
      color: edit?.color ?? defaultColor,
      hidden,
      edited: !!edit,
    })
    if (hidden) continue
    solid.push({ ...resolved, id, h })
    const add = (
      key: string,
      mat: string,
      dx: number,
      dy: number,
      pw: number,
      pd: number,
      z: number,
      ph: number,
      shape = 'box',
      customColor?: string,
    ) => {
      const pt = offset(resolved, resolved.a, dx, dy)
      const color =
        customColor ??
        (edit?.color && !['hardware', 'steel', 'charcoal', 'pale'].includes(mat) ? edit.color : undefined)
      box(id + '.' + key, 'fixture', mat, pt.x, pt.y, pw, pd, z, ph, resolved.a, shape, id, color)
    }
    if (kind === 'counter') {
      const plinthH = h >= 240 ? 100 : Math.round(h * 0.15)
      const slabH = h >= 120 ? 40 : Math.round(h * 0.25)
      add('plinth', 'charcoal', 0, 0, Math.max(20, w - 65), Math.max(20, d - 65), 0, plinthH)
      add(
        'cabinet',
        'cabinet',
        0,
        0,
        Math.max(20, w - 12),
        Math.max(20, d - 12),
        plinthH,
        Math.max(10, h - plinthH - slabH),
      )
      add('slab', 'stone', 0, 0, w, d, Math.max(0, h - slabH), slabH)
      const vert = id === 'counter-e',
        n = Math.max(1, Math.round((vert ? d : w) / 535))
      for (let i = 0; i < n; i++)
        add(
          'front' + i,
          'cabinet',
          vert ? -w / 2 + 6 : w * ((i + 0.5) / n - 0.5),
          vert ? d * ((i + 0.5) / n - 0.5) : d / 2 - 6,
          vert ? Math.min(20, w / 4) : Math.max(12, w / n - 7),
          vert ? Math.max(12, d / n - 7) : Math.min(20, d / 4),
          plinthH + 6,
          Math.max(8, h - plinthH - slabH - 18),
        )
      if (id === 'counter-n') {
        const sw = Math.min(770, w * 0.8),
          sd = Math.min(442, d * 0.72)
        add('sink', 'hardware', 0, Math.min(30, d * 0.05), sw, sd, h, 10)
        add('bowl', 'steel', 0, Math.min(30, d * 0.05), Math.max(20, sw - 66), Math.max(20, sd - 50), h + 10, 8)
        add('drain', 'charcoal', 0, Math.min(65, d * 0.12), Math.min(65, sw * 0.2), Math.min(65, sd * 0.2), h + 18, 4, 'round')
        add('tap', 'hardware', 0, -Math.min(228, d * 0.37), 35, 35, h, 282, 'round')
        add('spout', 'hardware', 0, -Math.min(137, d * 0.22), 35, Math.min(205, d * 0.35), h + 248, 35)
      } else if (vert) {
        const rw = Math.min(442, w * 0.72),
          rd = Math.min(590, d * 0.7)
        add('range', 'charcoal', -Math.min(10, w * 0.02), 0, rw, rd, h, 10)
        for (let i = 0; i < 3; i++)
          add(
            'ring' + i,
            'steel',
            i === 0 ? -Math.min(75, rw * 0.17) : Math.min(68, rw * 0.15),
            (i - 1) * Math.min(177, rd * 0.3),
            Math.min(146, rw * 0.33),
            Math.min(146, rd * 0.25),
            h + 10,
            6,
            'round',
          )
      }
    } else if (kind === 'tub' || kind === 'basin') {
      const rimH = Math.min(100, h * 0.4),
        sideT = Math.min(60, w * 0.25),
        endT = Math.min(60, d * 0.25)
      add('base', 'china', 0, 0, Math.max(20, w - 26), Math.max(20, d - 26), 0, Math.max(10, h - rimH))
      add(
        'recess',
        'pale',
        0,
        0,
        Math.max(16, w - sideT * 1.1),
        Math.max(16, d - endT * 1.1),
        Math.max(0, h - rimH),
        Math.min(36, rimH * 0.5),
      )
      for (const i of [-1, 1]) {
        add('side' + i, 'china', (w / 2 - sideT / 2) * i, 0, sideT, d, Math.max(0, h - rimH), rimH)
        add(
          'end' + i,
          'china',
          0,
          (d / 2 - endT / 2) * i,
          Math.max(10, w - sideT * 2),
          endT,
          Math.max(0, h - rimH),
          rimH,
        )
      }
      add('tap', 'hardware', 0, -d / 2 + Math.min(38, d * 0.2), Math.min(42, w * 0.2), Math.min(84, d * 0.25), h, 125)
    } else if (kind.startsWith('wc')) {
      const side = kind === 'wcSide'
      const tankT = Math.min(160, (side ? w : d) * 0.35)
      const seatOffset = Math.min(62, (side ? w : d) * 0.14)
      add(
        'seat',
        'china',
        side ? seatOffset : 0,
        side ? 0 : seatOffset,
        side ? Math.max(40, w - tankT * 0.78) : w,
        side ? d : Math.max(40, d - tankT * 0.78),
        0,
        h,
        'round',
      )
      add(
        'lid',
        'china',
        side ? seatOffset : 0,
        side ? 0 : seatOffset,
        side ? Math.max(40, w - tankT * 0.75) : w + 6,
        side ? d + 6 : Math.max(40, d - tankT * 0.75),
        h + 6,
        32,
        'round',
      )
      add(
        'tank',
        'china',
        side ? -w / 2 + tankT / 2 : 0,
        side ? 0 : -d / 2 + tankT / 2,
        side ? tankT : w,
        side ? d : tankT,
        0,
        Math.max(h, 740),
      )
    } else if (id === 'dress-storage') {
      const deskH = Math.min(750, Math.round(h * 0.45))
      const sideT = Math.min(44, d * 0.15)
      const topT = Math.min(32, deskH)
      for (const s of [-1, 1])
        add(
          'side' + s,
          'frame',
          0,
          s * (d / 2 - sideT / 2),
          Math.max(20, w - 20),
          sideT,
          0,
          Math.max(10, deskH - topT),
        )
      add(
        'back',
        'frame',
        w / 2 - Math.min(14, w * 0.08),
        0,
        Math.min(28, w * 0.14),
        Math.max(20, d - sideT * 2),
        0,
        Math.max(10, deskH - topT),
      )
      add('top', 'china', 0, 0, w, d, Math.max(0, deskH - topT), topT)
      for (const [idx, s] of [-1, 1].entries()) {
        add(
          'drawer' + idx,
          'frame',
          -w / 2 + Math.min(24, w * 0.1),
          s * (d * 0.24),
          Math.min(48, w * 0.2),
          Math.max(16, d * 0.44),
          Math.max(0, deskH - 165),
          Math.min(130, Math.max(20, deskH - 40)),
        )
        add(
          'handle' + idx,
          'hardware',
          -w / 2 + 4,
          s * (d * 0.24),
          10,
          Math.min(90, d * 0.18),
          Math.max(10, deskH - 105),
          12,
        )
      }
      if (h > deskH + 140) {
        add(
          'mirrorFrame',
          'frame',
          w / 2 - Math.min(22, w * 0.1),
          0,
          Math.min(36, w * 0.16),
          Math.max(20, d * 0.86),
          deskH + 70,
          h - deskH - 70,
        )
        if (h > deskH + 200)
          add(
            'mirror',
            'pale',
            w / 2 - Math.min(42, w * 0.18),
            0,
            10,
            Math.max(16, d * 0.78),
            deskH + 105,
            h - deskH - 140,
          )
      }
    } else if (id === 'storage-core') {
      const bodyZ = Math.min(140, Math.round(h * 0.12))
      add('plinth', 'charcoal', 0, -24, Math.max(40, w - 50), Math.max(40, d - 90), 0, bodyZ)
      add('back', 'frame', 0, -d / 2 + 12, w, 24, bodyZ, Math.max(20, h - bodyZ), 'box', '#f3efe7')
      for (const s of [-1, 1])
        add(
          'side' + s,
          'frame',
          s * (w / 2 - 12),
          0,
          24,
          Math.max(40, d - 12),
          bodyZ,
          Math.max(20, h - bodyZ),
          'box',
          '#ebe5da',
        )
      const shelfZs = [bodyZ + 10, 430, 710, 990, 1270, 1558].filter((z) => z + 26 < h)
      const shelfW = Math.max(40, w - 48)
      const shelfD = Math.max(40, d - 34)
      for (const [si, sz] of shelfZs.entries())
        add('shelf' + si, 'oak', 0, -4, shelfW, shelfD, sz, 22, 'box', '#dfcfb8')
      const shoeRows: [number, [string, string, number][]][] = [
        [
          bodyZ + 32,
          [
            ['#f8f9fa', '#e2d6c3', 48],
            ['#26292e', '#1c1e22', 82],
          ],
        ],
        [
          452,
          [
            ['#6b4226', '#2a1d14', 44],
            ['#d6c4ac', '#4b3f35', 40],
          ],
        ],
        [
          732,
          [
            ['#294374', '#ffffff', 50],
            ['#b3543a', '#f2eee6', 46],
          ],
        ],
        [
          1012,
          [
            ['#3a3f47', '#f2f2f2', 48],
            ['#ceb99c', '#5a4e42', 38],
          ],
        ],
      ]
      for (const [ri, [rz, pairs]] of shoeRows.entries()) {
        if (rz + 130 >= h) continue
        for (const [pi, [upperCol, soleCol, ankleH]] of pairs.entries()) {
          const pairCx = (pi === 0 ? -1 : 1) * Math.min(200, w * 0.23)
          for (const foot of [-1, 1]) {
            const sx = pairCx + foot * Math.min(54, w * 0.068)
            const key = `shoe${ri}_${pi}_${foot > 0 ? 'r' : 'l'}`
            add(key + '.sole', 'cabinet', sx, 16, 82, 235, rz, 16, 'box', soleCol)
            add(key + '.vamp', 'cabinet', sx, 20, 76, 215, rz + 16, 42, 'box', upperCol)
            add(key + '.heel', 'cabinet', sx, -38, 72, 100, rz + 16, ankleH, 'box', upperCol)
          }
        }
      }
      if (h > 1650) {
        for (const s of [-1, 1]) {
          add(
            'upperDoor' + s,
            'frame',
            s * (w / 4 - 2),
            d / 2 - 12,
            Math.max(20, w / 2 - 20),
            20,
            1580,
            h - 1580,
            'box',
            '#f7f5f0',
          )
          add('upperHandle' + s, 'hardware', s * 28, d / 2 - 2, 10, 12, 1640, 110)
        }
      }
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
  dim(main, '안방 · 드레스룸 벽', storageLeft, suiteTop - 170, storageRight, suiteTop - 170)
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
    for (const obj of [...parts, ...rooms, ...solid, ...builtInList]) {
      obj.x = w - obj.x
      obj.a = obj.a === 0 ? 0 : -obj.a
    }
    for (const b of builtInList) b.baseX = w - b.baseX
    for (const d of dimensions) {
      d.p.x = w - d.p.x
      d.q.x = w - d.q.x
    }
    for (const hinge of doors) {
      hinge.x = w - hinge.x
      hinge.start = 180 - hinge.start
      hinge.end = 180 - hinge.end
    }
    bayCover.x = w - bayCover.x
  }
  return {
    parts,
    rooms,
    solid,
    doors,
    widths,
    mirrored,
    config: c,
    w,
    d: balconyAxis,
    dimensions,
    builtIns: builtInList,
    bayCover,
  }
}
export type House = ReturnType<typeof build>
