import {
  defaults,
  build,
  migrateConfig,
  type DoorWidths,
  type Rect,
  type Config,
} from './architecture.ts'
export const catalog = [
  ['sofa', '패브릭 소파', 2800, 950, 850, '#b4bca9', 7200, 6320, 0],
  ['fridge', '냉장고', 910, 880, 1850, '#adc2c4', 6000, 2390, -90],
  ['bed', '퀸 침대', 1550, 2060, 970, '#d4b6a0', 10650, 5750, 90],
  ['dining', '식탁', 1450, 800, 745, '#b68156', 6480, 4350, 0],
  ['chair', '의자', 460, 500, 840, '#ad7655', 6250, 4870, 180],
  ['desk', '책상', 1400, 680, 740, '#bb9168', 1300, 6750, 0],
  ['tv', 'TV', 1440, 245, 910, '#292e35', 5650, 6510, 270],
  ['tvstand', 'TV장', 1800, 390, 470, '#937562', 5730, 6580, 270],
  ['washer', '세탁기', 700, 760, 990, '#e1e3e4', 3970, 1190, 0],
  ['dryer', '건조기', 700, 750, 980, '#afb9c0', 4010, 1180, 0],
  ['closet', '옷장', 1600, 600, 2140, '#e5ded2', 12020, 5960, 90],
  ['drawers', '수납장', 1120, 440, 920, '#bd9067', 3080, 6580, 270],
  ['table', '거실 테이블', 1060, 550, 410, '#9e745d', 7180, 5350, 0],
  ['lamp', '플로어 조명', 380, 380, 1590, '#e1c598', 5730, 7560, 0],
  ['curtain', '커튼', 2740, 110, 2190, '#ebe3d7', 7250, 7970, 0],
  ['rug', '러그', 2300, 1600, 12, '#c5b2a3', 7350, 5810, 0],
  ['custom', '직접 만들기', 600, 600, 600, '#96aeba', 7300, 4530, 0],
] as const
export type Kind = (typeof catalog)[number][0]
export type Item = Rect & {
  id: string
  kind: Kind
  name: string
  h: number
  color: string
  brand: string
  price: number
  url: string
  material: string
  side: number
  back: number
  front: number
  top: number
  open: number
  image?: string
  model?: string
}
export type Style = {
  wall: string
  oak: string
  ceiling: string
  light: number
  warm: number
  sun: number
  overrides: Record<string, string>
}
export const presets = [
  ['웜 미니멀', '#f8f5ee', '#ddbd99', '#fff9f0', 1, 0.24],
  ['모던 프리미엄', '#dadada', '#91877e', '#ffffff', 1.04, 0.02],
  ['내추럴 우드', '#f5f0df', '#c38f5f', '#f8efda', 1.03, 0.42],
  ['화이트 미니멀', '#ffffff', '#e3ded5', '#ffffff', 1.08, 0],
] as const
export function style(n = 0): Style {
  const [, wall, oak, ceiling, light, warm] = presets[n]
  return { wall, oak, ceiling, light, warm, sun: 315, overrides: {} }
}
export const uid = () => crypto.randomUUID()
export function create(kind: Kind): Item {
  const [, name, w, d, h, color, x, y, a] = catalog.find((m) => m[0] === kind)!
  return {
    id: uid(),
    kind,
    name,
    w,
    d,
    h,
    color,
    x,
    y,
    a,
    brand: '',
    price: 0,
    url: '',
    material: ['fridge', 'washer', 'dryer', 'tv'].includes(kind)
      ? '금속'
      : ['sofa', 'bed', 'curtain', 'rug'].includes(kind)
        ? '패브릭'
        : '우드',
    side: 0,
    back: 0,
    front: 0,
    top: 0,
    open: kind === 'fridge' ? w / 2 : kind === 'drawers' ? 360 : kind === 'closet' ? 480 : 0,
  }
}
export type Layout = { name: string; items: Item[]; style: Style }
export type Project = {
  version: 1
  planRevision?: string
  mirrored: boolean
  config: Config
  doorWidths?: DoorWidths
  layouts: Layout[]
  active: number
}
export const blank = (name = '시안 A'): Layout => ({ name, items: [], style: style() })
export function reflectItem(item: Item, width: number): Item {
  return { ...item, x: width - item.x, a: item.a === 0 ? 0 : -item.a }
}
export function flipProject(p: Project): Project {
  const c = p.config
  const width = c.west + c.east + c.living + c.master
  return {
    ...p,
    mirrored: !p.mirrored,
    layouts: p.layouts.map((layout) => ({
      ...layout,
      items: layout.items.map((f) => reflectItem(f, width)),
    })),
  }
}
export function initial(): Project {
  return flipProject({
    version: 1,
    planRevision: '56A',
    mirrored: false,
    config: { ...defaults },
    layouts: [
      blank(),
      {
        name: '시안 B · 예시',
        style: style(2),
        items: (['sofa', 'bed', 'dining', 'desk', 'fridge', 'lamp', 'rug', 'table'] as Kind[]).map(
          create,
        ),
      },
    ],
    active: 0,
  })
}
export function validUrl(value: string) {
  try {
    return value.length < 4096 && ['https:', 'http:'].includes(new URL(value).protocol)
  } catch {
    return false
  }
}
export function parse(input: string): Project {
  const p = JSON.parse(input) as Project
  const check = (ok: boolean) => {
    if (!ok) throw Error('지원하지 않는 백업 형식이거나 값이 올바르지 않아요.')
  }
  const color = (s: string) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s)
  const num = (v: number, min = 0, max = 99999) => Number.isFinite(v) && v >= min && v <= max
  check(
    p.version === 1 &&
      Array.isArray(p.layouts) &&
      Number.isInteger(p.active) &&
      !!p.layouts[p.active] &&
      p.layouts.length <= 50,
  )
  p.config = migrateConfig(p.config, p.planRevision)
  p.planRevision = '56A'
  build(p.config, p.doorWidths)
  for (const l of p.layouts) {
    const s = l.style
    check(s.overrides !== null && typeof s.overrides === 'object' && !Array.isArray(s.overrides))
    check(
      typeof l.name === 'string' &&
        [s.wall, s.oak, s.ceiling, ...Object.values(s.overrides)].every(color) &&
        num(s.light, 0.1, 3) &&
        num(s.warm, 0, 1) &&
        num(s.sun, 0, 360),
    )
    check(
      Array.isArray(l.items) &&
        l.items.length <= 300 &&
        new Set(l.items.map((f) => f.id)).size === l.items.length,
    )
    for (const f of l.items) {
      check(
        catalog.some((m) => m[0] === f.kind) &&
          [f.id, f.name, f.brand, f.material, f.url].every(
            (v) => typeof v === 'string' && v.length < 4096,
          ),
      )
      check(
        color(f.color) &&
          num(f.price, 0, 1e13) &&
          [f.w, f.h, f.d].every((v) => num(v, 1, 20000)) &&
          num(f.x, -30000, 50000) &&
          [f.y, f.a].every((v) => num(v, -30000, 30000)) &&
          [f.side, f.back, f.front, f.top, f.open].every((v) => num(v, 0, 10000)),
      )
      check(!f.image || /^data:image\/(jpeg|png|webp);base64,/.test(f.image))
      check(!f.model || /^data:application\/octet-stream;base64,/.test(f.model))
    }
  }
  // v1.0 backups stored all layouts in the original, right-bedroom orientation.
  if (p.mirrored === undefined) return flipProject({ ...p, mirrored: false })
  check(typeof p.mirrored === 'boolean')
  return p
}
