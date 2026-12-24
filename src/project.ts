import { validLighting, type Lighting } from './lighting.ts'
import {decorCatalog, hanging, isDecor} from './decor.ts'
import { validFixtures, type Fixtures } from './fixture-options.ts'
import {validSample,validPhoto,targets,type Sample,type Target} from './samples.ts'
import {validateAsset,validSources,assetKey,type Asset,type Sources} from './assets.ts'
import {
  defaults,
  build,
  migrateConfig,
  builtInNames,
  type BuiltInEdit,
  type DoorWidths,
  type Rect,
  type Config,
} from './architecture.ts'
export const catalog = [
  ['sofa', '패브릭 소파', 2800, 950, 850, '#b4bca9', 7200, 6320, 0],
  ['fridge', '냉장고', 910, 880, 1850, '#adc2c4', 6000, 2390, -90],
  ['bed', '퀸 침대', 1650, 2200, 970, '#d4b6a0', 10650, 5750, 90],
  ['dining', '식탁', 1450, 800, 745, '#b68156', 6480, 4350, 0],
  ['chair', '의자', 460, 500, 840, '#ad7655', 6250, 4870, 180],
  ['frameDesk', '철제 프레임 책상', 1200, 600, 740, '#f3f3ef', 1300, 6750, 0],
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
  ['homeWardrobe1', '우리집 옷장 1', 1670, 550, 2100, '#6c5749', 420, 6500, -90],
  ['homeWardrobe2', '우리집 옷장 2', 3300, 650, 2150, '#5c4637', 12050, 5550, 90],
  ['homeSofa', '우리집 소파', 2950, 1000, 900, '#a79986', 7250, 6320, 0],
  ['homeFridge', '우리집 냉장고', 912, 880, 1853, '#cfaab4', 6000, 2390, -90],
  ['homeRecycleBin', '우리집 3단 분리수거함', 380, 440, 1200, '#f3f4f6', 6130, 3285, -90],
  ['homeBed', '우리집 침대', 1650, 2200, 970, '#c8b49e', 10650, 5750, 90],
  ['homeGamingDesk', '우리집 게이밍 책상', 1600, 800, 1260, '#23272e', 1350, 6800, 0],
  ['homeGamingMonitor', '우리집 게이밍 모니터', 820, 260, 540, '#1d2128', 1350, 6550, 0],
  ['homeWasherTower', '우리집 세탁기·건조기', 686, 844, 1968, '#2e3136', 3720, 1230, -90],
  ['homeAirPurifier', '우리집 공기청정기', 380, 406, 712, '#e8e6e2', 8780, 7600, 0],
  ['homeDishwasher', '우리집 식기세척기', 555, 500, 450, '#e8ddd0', 6950, 1200, 0],
  ['homeTv', '우리집 벽걸이 TV', 1447, 40, 828, '#181a1e', 9018, 6515, 90],
  ['homeTvStand', '우리집 TV 수납장', 2600, 400, 340, '#d6bfa8', 8838, 6515, 90],
  ['homeSpeaker', '우리집 스피커', 210, 310, 360, '#191b1f', 8855, 7630, 90],
  ['homeShelf', '우리집 장식장', 1200, 300, 1250, '#c29b70', 2940, 6880, -90],
  ['homeMiniFridge', '우리집 미니 냉장고', 480, 500, 840, '#e6e8ec', 4950, 7550, 180],
  ['homeLiftTable', '우리집 리프트업 테이블', 1200, 540, 372, '#d9c5aa', 7250, 5400, 0],
  ['homeUmbrellaStand', '우리집 우산꽂이', 220, 220, 860, '#2d3138', 830, 2980, 0],
  ['homeFloorLamp', '우리집 간접조명등', 360, 360, 1580, '#f3dfbe', 5750, 7650, 0],
  ...decorCatalog,
] as const
export type Kind = (typeof catalog)[number][0]
export const isRug = (kind: Kind) => kind === 'rug' || kind === 'layeredRug'
export const isFridge = (kind: Kind) => kind === 'fridge' || kind === 'homeFridge'
export const hasFridgeDoors = (kind: Kind) => kind === 'homeFridge' || kind === 'homeMiniFridge'
export const hasWasherDoors = (kind: Kind) =>
  kind === 'homeWasherTower' || kind === 'washer' || kind === 'dryer'
export const hasWardrobeDoors = (kind: Kind) => kind === 'homeWardrobe2'
export const hasLampLight = (kind: Kind) => kind === 'homeFloorLamp' || kind === 'lamp'
export const hasSpeakerAudio = (kind: Kind) => kind === 'homeSpeaker'
export const hasLiftTop = (kind: Kind) => kind === 'homeLiftTable'
export const hasInteractiveModel = (kind: Kind) =>
  hasFridgeDoors(kind) ||
  hasWasherDoors(kind) ||
  hasWardrobeDoors(kind) ||
  hasLampLight(kind) ||
  hasSpeakerAudio(kind) ||
  hasLiftTop(kind)
export const itemZ = (f: { z?: number }) => f.z ?? 0
export type Item = Rect & {
  locked?: boolean
  flipped?: boolean
  groupId?: string
  product?: {id:string;version:number;sources:Sources}
  id: string
  kind: Kind
  name: string
  h: number
  z?: number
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
export type WallpaperPattern = 'silk' | 'linen' | 'paint' | 'temba' | 'wainscot' | 'concrete' | 'custom'
export type TilePattern = 'porcelain' | 'marble' | 'terrazzo' | 'subway' | 'mosaic'
export type TileSize = '300x300' | '300x600' | '600x600' | '600x1200'
export type HardwareFinish = 'chrome' | 'nickel' | 'black' | 'gold'
export type BathPartition = 'glass' | 'brick' | 'none'
export type SurfaceFinish = {
  color?: string
  wallpaper?: WallpaperPattern
  tile?: TilePattern
  tileSize?: TileSize
  groutColor?: string
  groutWidth?: number
  gloss?: number
  image?: string
}
export type BathStyle = {
  fixtures?: Fixtures
  wallImage?: string
  floorImage?: string
  wallColor: string
  wallTile: TilePattern
  wallTileSize: TileSize
  floorColor: string
  floorTile: TilePattern
  floorTileSize: TileSize
  groutColor: string
  groutWidth: number
  hardware: HardwareFinish
  ledKelvin?: 3000 | 4000 | 6000
  shelfDepth?: 0 | 100 | 150
  mirrorLed: boolean
  partition: BathPartition
}
export const defaultBath = (): BathStyle => ({
  wallColor: '#e9e4dc',
  wallTile: 'porcelain',
  wallTileSize: '600x600',
  floorColor: '#cfc9bf',
  floorTile: 'porcelain',
  floorTileSize: '300x300',
  groutColor: '#dad4ca',
  groutWidth: 2,
  hardware: 'nickel',
  mirrorLed: true,
  partition: 'glass',
})
export const hardwareColors: Record<HardwareFinish, string> = {
  chrome: '#dce2e8',
  nickel: '#bdb8ae',
  black: '#22252a',
  gold: '#c9a66b',
}
export type Style = {
  lighting?: Lighting
  wall: string
  oak: string
  ceiling: string
  light: number
  warm: number
  sun: number
  overrides: Record<string, string>
  wallFinish?: WallpaperPattern
  wallImage?: string
  surfaces?: Record<string, SurfaceFinish>
  bath?: BathStyle
  photoreal?: boolean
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
    ...(isDecor(kind) && hanging[kind] ? {z:hanging[kind]} : {}),
    ...(kind === 'homeTv' ? { z: 920 } : kind === 'homeSpeaker' ? { z: 340 } : {}),
    brand: '',
    price: 0,
    url: '',
    material: isDecor(kind)
      ? [
          'entrySlider',
          'haloMirror',
          'archMirror',
          'phPendant',
          'arcFloorLamp',
          'wallSconce',
          'glassCoffeeTable',
          'trolleyCart',
          'wallClock',
        ].includes(kind)
        ? '금속'
        : [
            'oakScreen',
            'woodRelief',
            'rattanBench',
            'islandStool',
            'rattanCabinet',
            'magazineRack',
            'turntableStand',
            'wishboneChair',
            'consoleDesk',
            'openBookshelf',
            'linearPendant',
            'fireplaceConsole',
          ].includes(kind)
          ? '우드'
          : ['boucleChair', 'knitPouf', 'chaiseSofa', 'velvetBench', 'layeredRug'].includes(kind)
            ? '패브릭'
            : '혼합'
      :
      isFridge(kind) ||
      [
        'washer',
        'dryer',
        'tv',
        'homeGamingMonitor',
        'homeWasherTower',
        'homeAirPurifier',
        'homeDishwasher',
        'homeTv',
        'homeSpeaker',
        'homeMiniFridge',
        'homeUmbrellaStand',
        'homeFloorLamp',
      ].includes(kind)
        ? '금속'
        : kind === 'homeSofa'
          ? '가죽'
          : ['sofa', 'bed', 'homeBed', 'curtain', 'rug'].includes(kind)
            ? '패브릭'
            : '우드',
    side: 0,
    back: 0,
    front: 0,
    top: 0,
    open: isFridge(kind)
      ? w / 2
      : kind === 'drawers' || kind === 'homeWardrobe1'
        ? 360
        : kind === 'closet'
          ? 480
          : kind === 'homeRecycleBin'
            ? 220
            : kind === 'homeWasherTower' || kind === 'homeMiniFridge'
              ? 450
              : kind === 'homeDishwasher'
                ? 340
                : 0,
  }
}
export const briefKeys = ['wall','floor','paper','note','wallRate','floorRate','extra'] as const
export type Brief = Partial<Record<typeof briefKeys[number],string>>
export type Layout = {
  // Camera metadata only. Stored in plan mm, excluded from the scene fingerprint.
  vrPins?: {room:string;x:number;y:number}[]
  assigned?: Partial<Record<Target,string>>
  brief?: Brief
  id?: string
  name: string
  items: Item[]
  style: Style
  builtIns?: Record<string, BuiltInEdit>
}
export type Project = {
  samples?: Sample[]
  assets?:Asset[]
  version: 1
  planRevision?: string
  mirrored: boolean
  config: Config
  doorWidths?: DoorWidths
  layouts: Layout[]
  active: number
}
export const blank = (name = '시안 A'): Layout => ({ id: uid(), name, items: [], style: style() })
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
      ...(layout.vrPins ? {vrPins:layout.vrPins.map(p=>({...p,x:width-p.x}))}:{}),
      items: layout.items.map((f) => reflectItem(f, width)),
      ...(layout.builtIns
        ? {
            builtIns: Object.fromEntries(
              Object.entries(layout.builtIns).map(([id, e]) => [
                id,
                {
                  ...e,
                  ...(e.dx !== undefined ? { dx: -e.dx } : {}),
                  ...(e.a !== undefined ? { a: e.a === 0 ? 0 : -e.a } : {}),
                },
              ]),
            ),
          }
        : {}),
    })),
  }
}
export function initial(): Project {
  return flipProject({
    version: 1,
    planRevision: '56A-4',
    mirrored: false,
    config: { ...defaults },
    layouts: [
      {
        ...blank(),
        items: (
          ['homeFridge', 'homeRecycleBin', 'homeWasherTower', 'homeUmbrellaStand', 'homeFloorLamp'] as Kind[]
        ).map(create),
      },
      {
        id: uid(),
        name: '시안 B · 예시',
        style: style(2),
        items: (
          [
            'sofa',
            'bed',
            'dining',
            'desk',
            'homeFridge',
            'homeRecycleBin',
            'homeWasherTower',
            'homeUmbrellaStand',
            'lamp',
            'rug',
            'table',
          ] as Kind[]
        ).map(create),
      },
    ],
    active: 0,
  })
}
export const CLOUD_MODEL_URL_RE =
  /^https:\/\/rvaowhriekibxtcpyalu\.supabase\.co\/storage\/v1\/object\/public\/home-studio-public\/[0-9a-f-]{36}\/models\/[0-9a-f]{64}\.glb$/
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
  const isImg = (s: string) => /^data:image\/(jpeg|png|webp);base64,/.test(s) && s.length < 4_000_000
  const wpSet = new Set(['silk', 'linen', 'paint', 'temba', 'wainscot', 'concrete', 'custom'])
  const tileSet = new Set(['porcelain', 'marble', 'terrazzo', 'subway', 'mosaic'])
  const sizeSet = new Set(['300x300', '300x600', '600x600', '600x1200'])
  const hwSet = new Set(['chrome', 'nickel', 'black', 'gold'])
  const partSet = new Set(['glass', 'brick', 'none'])
  check(
    p.version === 1 &&
      Array.isArray(p.layouts) &&
      Number.isInteger(p.active) &&
      !!p.layouts[p.active] &&
      p.layouts.length <= 50,
  )
  if(p.assets!==undefined){
    check(Array.isArray(p.assets)&&p.assets.length<=100)
    p.assets=p.assets.map(validateAsset)
    check(new Set(p.assets.map(assetKey)).size===p.assets.length)
  }
  p.config = migrateConfig(p.config, p.planRevision)
  p.planRevision = p.planRevision || '56A-3'
  build(p.config, p.doorWidths)
  if (p.samples !== undefined) {
    check(Array.isArray(p.samples) && p.samples.length <= 100 && p.samples.every(validSample))
    check(new Set(p.samples.map(v=>v.id)).size===p.samples.length)
  }
  const layoutIds = new Set<string>()
  for (const l of p.layouts) {
    if (typeof l.id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(l.id) || layoutIds.has(l.id)) l.id = uid()
    layoutIds.add(l.id)
    if(l.vrPins!==undefined)check(Array.isArray(l.vrPins)&&l.vrPins.length<=24&&l.vrPins.every(p=>
      p && ['living','kitchen','master','west','east','bath','ensuite'].includes(p.room)
      &&[p.x,p.y].every(v=>Number.isSafeInteger(v)&&Math.abs(v)<100000)))
    if(l.assigned !== undefined){
      check(!!l.assigned && typeof l.assigned==='object' && !Array.isArray(l.assigned))
      for(const [k,id] of Object.entries(l.assigned)) check(targets.some(t=>t===k) && !!p.samples?.some(v=>v.target===k && v.id===id))
    }
    if (l.brief !== undefined) {
      check(l.brief !== null && typeof l.brief === 'object' && !Array.isArray(l.brief))
      for (const [key, value] of Object.entries(l.brief)) {
        check(briefKeys.some(k => k === key) && typeof value === 'string' && value.length <= 500)
        if (key.endsWith('Rate')) check(/^\d{0,9}$/.test(value))
        if (key === 'extra') check(/^\d{0,2}$/.test(value))
      }
    }
    const s = l.style
    check(s.overrides !== null && typeof s.overrides === 'object' && !Array.isArray(s.overrides))
    check(
      typeof l.name === 'string' &&
        [s.wall, s.oak, s.ceiling, ...Object.values(s.overrides)].every(color) &&
        num(s.light, 0.1, 3) &&
        num(s.warm, 0, 1) &&
        num(s.sun, 0, 360),
    )
    check(s.lighting === undefined || validLighting(s.lighting))
    check(s.wallFinish === undefined || wpSet.has(s.wallFinish))
    check(s.wallImage === undefined || isImg(s.wallImage))
    check(s.photoreal === undefined || typeof s.photoreal === 'boolean')
    if (s.surfaces !== undefined) {
      check(s.surfaces !== null && typeof s.surfaces === 'object' && !Array.isArray(s.surfaces))
      for (const sf of Object.values(s.surfaces)) {
        check(sf !== null && typeof sf === 'object' && !Array.isArray(sf))
        check(sf.color === undefined || color(sf.color))
        check(sf.wallpaper === undefined || wpSet.has(sf.wallpaper))
        check(sf.tile === undefined || tileSet.has(sf.tile))
        check(sf.tileSize === undefined || sizeSet.has(sf.tileSize))
        check(sf.groutColor === undefined || color(sf.groutColor))
        check(sf.groutWidth === undefined || num(sf.groutWidth, 0.5, 8))
        check(sf.gloss === undefined || num(sf.gloss, 0, 1))
        check(sf.image === undefined || isImg(sf.image))
      }
    }
    if (s.bath !== undefined) {
      const b = s.bath
      check(b !== null && typeof b === 'object' && !Array.isArray(b))
      check(
        (b.fixtures === undefined || validFixtures(b.fixtures)) &&
        (b.wallImage===undefined || validPhoto(b.wallImage)) &&
        (b.floorImage===undefined || validPhoto(b.floorImage)) &&
        color(b.wallColor) &&
          tileSet.has(b.wallTile) &&
          sizeSet.has(b.wallTileSize) &&
          color(b.floorColor) &&
          tileSet.has(b.floorTile) &&
          sizeSet.has(b.floorTileSize) &&
          color(b.groutColor) &&
          num(b.groutWidth, 0.5, 8) &&
          hwSet.has(b.hardware) &&
          (b.ledKelvin === undefined || [3000,4000,6000].includes(b.ledKelvin)) &&
          (b.shelfDepth === undefined || [0,100,150].includes(b.shelfDepth)) &&
          typeof b.mirrorLed === 'boolean' &&
          partSet.has(b.partition),
      )
    }
    check(
      Array.isArray(l.items) &&
        l.items.length <= 300 &&
        new Set(l.items.map((f) => f.id)).size === l.items.length,
    )
    for (const f of l.items) {
      check(f.locked === undefined || typeof f.locked === 'boolean')
      check(f.flipped === undefined || typeof f.flipped === 'boolean')
      check(f.groupId === undefined || (typeof f.groupId === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(f.groupId)))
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
          (f.z === undefined || num(f.z, 0, 10000)) &&
          num(f.x, -30000, 50000) &&
          [f.y, f.a].every((v) => num(v, -30000, 30000)) &&
          [f.side, f.back, f.front, f.top, f.open].every((v) => num(v, 0, 10000)),
      )
      if(f.product!==undefined) check(!!f.product&&typeof f.product.id==='string'&&/^[\w-]{1,80}$/.test(f.product.id)&&Number.isSafeInteger(f.product.version)&&f.product.version>0&&validSources(f.product.sources))
      check(!f.image || /^data:image\/(jpeg|png|webp);base64,/.test(f.image))
      check(
        !f.model ||
          /^data:application\/octet-stream;base64,/.test(f.model) ||
          CLOUD_MODEL_URL_RE.test(f.model),
      )
    }
    if (l.builtIns !== undefined) {
      check(l.builtIns !== null && typeof l.builtIns === 'object' && !Array.isArray(l.builtIns))
      for (const [id, e] of Object.entries(l.builtIns)) {
        check(
          Object.hasOwn(builtInNames, id) &&
            e !== null &&
            typeof e === 'object' &&
            !Array.isArray(e),
        )
        check(e.name === undefined || (typeof e.name === 'string' && e.name.length < 4096))
        check(e.dx === undefined || num(e.dx, -30000, 30000))
        check(e.dy === undefined || num(e.dy, -30000, 30000))
        check(e.a === undefined || num(e.a, -30000, 30000))
        check(e.w === undefined || num(e.w, 20, 20000))
        check(e.d === undefined || num(e.d, 20, 20000))
        check(e.h === undefined || num(e.h, 20, 20000))
        check(e.color === undefined || color(e.color))
        check(e.hidden === undefined || typeof e.hidden === 'boolean')
        check(e.mode === undefined || ['glass', 'wall', 'open'].includes(e.mode))
      }
    }
  }
  // v1.0 backups stored all layouts in the original, right-bedroom orientation.
  if (p.mirrored === undefined) return flipProject({ ...p, mirrored: false })
  check(typeof p.mirrored === 'boolean')
  return p
}
