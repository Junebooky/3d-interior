import { corners, type House, type Room, type Rect } from './architecture.ts'
import { inside, inspect, intersects, walkable } from './checks.ts'
import { defaultBath, hasLampLight, itemZ, type Item, type Layout, type Style } from './project.ts'
import { manualFinish } from './samples.ts'

// Styling suggestions from the supplied home-styling brief. They are not construction tolerances.
export const palettes = [
  {
    name: '웜 미니멀',
    wall: '#f6f2e9',
    oak: '#dfbe98',
    ceiling: '#fffaf2',
    wallFinish: 'silk',
    light: 1.03,
    warm: 0.26,
    accent: '#ad9072',
    pair: '오트밀 커튼 · 크림 러그',
    materials: ['내추럴 오크', '린넨'],
  },
  {
    name: '재팬디',
    wall: '#ece8dc',
    oak: '#b99770',
    ceiling: '#f9f6ed',
    wallFinish: 'linen',
    light: 1,
    warm: 0.34,
    accent: '#817f61',
    pair: '아마색 커튼 · 올리브 쿠션',
    materials: ['린넨', '모루 유리'],
  },
  {
    name: '콰이어트 럭셔리',
    wall: '#e9dfd4',
    oak: '#a78872',
    ceiling: '#f8f4ee',
    wallFinish: 'silk',
    light: 0.96,
    warm: 0.21,
    accent: '#74624f',
    pair: '샌드 커튼 · 토프 러그',
    materials: ['트라버틴', '브러시드 스테인리스'],
  },
  {
    name: '모던 그레이지',
    wall: '#e3e1db',
    oak: '#c2b4a3',
    ceiling: '#f7f7f4',
    wallFinish: 'paint',
    light: 1.06,
    warm: 0.12,
    accent: '#747875',
    pair: '펄 그레이 커튼 · 차콜 쿠션',
    materials: ['대형 포세린', '모루 유리'],
  },
  {
    name: '오가닉 모던',
    wall: '#f1ebdf',
    oak: '#ceb18a',
    ceiling: '#fcf8f0',
    wallFinish: 'linen',
    light: 1.02,
    warm: 0.29,
    accent: '#a07964',
    pair: '아이보리 커튼 · 클레이 러그',
    materials: ['플라스터', '부클레', '수공예풍 타일'],
  },
  {
    name: '모던 월넛',
    wall: '#e7dfd5',
    oak: '#88634e',
    ceiling: '#f8f1e9',
    wallFinish: 'silk',
    light: 1.09,
    warm: 0.31,
    accent: '#54534d',
    pair: '웜 화이트 커튼 · 모카 러그',
    materials: ['월넛', '브러시드 스테인리스'],
  },
  {
    name: '모던 호텔',
    wall: '#ded7ca',
    oak: '#93765f',
    ceiling: '#fff9f0',
    wallFinish: 'silk',
    light: 0.95,
    warm: 0.32,
    accent: '#b39860',
    pair: '샴페인 커튼 · 황동 스탠드',
    materials: ['트라버틴', '월넛'],
  },
  {
    name: '모던 클래식',
    wall: '#f5eee2',
    oak: '#b8946f',
    ceiling: '#fffcf5',
    wallFinish: 'wainscot',
    light: 1.05,
    warm: 0.23,
    accent: '#766353',
    pair: '아이보리 커튼 · 골드 프레임',
    materials: ['린넨', '트라버틴'],
  },
  {
    name: '내추럴',
    wall: '#faf7ec',
    oak: '#d7c19c',
    ceiling: '#fffefa',
    wallFinish: 'linen',
    light: 1.12,
    warm: 0.17,
    accent: '#718661',
    pair: '올리브 나무 · 라탄 바구니',
    materials: ['내추럴 오크', '린넨'],
  },
  {
    name: '모노톤',
    wall: '#e6e7e7',
    oak: '#96918c',
    ceiling: '#ffffff',
    wallFinish: 'paint',
    light: 1.08,
    warm: 0.03,
    accent: '#313235',
    pair: '차콜 러그 · 블랙 프레임',
    materials: ['대형 포세린', '브러시드 스테인리스'],
  },
  {
    name: '미드센추리',
    wall: '#efe5d2',
    oak: '#986445',
    ceiling: '#fff7e8',
    wallFinish: 'paint',
    light: 1,
    warm: 0.28,
    accent: '#b25331',
    pair: '테라코타 액자 · 카멜 가죽',
    materials: ['월넛', '모루 유리'],
  },
  {
    name: '하이엔드 미니멀',
    wall: '#f3f2ee',
    oak: '#cfc3b2',
    ceiling: '#fffefa',
    wallFinish: 'paint',
    light: 1.11,
    warm: 0.1,
    accent: '#8e8981',
    pair: '오프화이트 러그 · 스톤 오브제',
    materials: ['대형 포세린', '플라스터'],
  },
] as const
export const materialIdeas = {
  '내추럴 오크': '마루와 TV장 중 한 곳에 밝은 나뭇결을 써 보세요.',
  린넨: '커튼에 결을 더하고 벽지는 은은한 직조감으로 연결하세요.',
  트라버틴: '기공이 있는 베이지 석재는 상판 한 곳부터 비교해 보세요.',
  '브러시드 스테인리스': '수전과 조명 프레임을 무광 은색으로 맞춰 보세요.',
  '대형 포세린': '욕실 두 곳에서 600 × 1200 mm 타일의 줄눈과 절단 위치를 비교하세요.',
  '모루 유리': '시선이 부담되는 중문이나 파티션에 세로 결 유리를 고려해 보세요.',
  플라스터: '가장 빛이 잘 드는 벽에 미세한 요철이 어떻게 보이는지 샘플로 확인하세요.',
  부클레: '직조감이 두드러지는 쿠션 한두 개로 시작해 보세요.',
  월넛: '어두운 우드는 한 면을 중심으로 두고 옆에는 밝은 패브릭을 비교하세요.',
  '수공예풍 타일': '색 편차가 있는 타일은 세면대 뒤 한 면부터 검토하세요.',
}
export type Palette = (typeof palettes)[number]
export type Scope = { walls: boolean; floor: boolean; light: boolean; bath?: boolean }
export function styledLayout(layout: Layout, p: Palette, scope: Scope): Layout {
  const patch: Partial<Style> = {}
  if (scope.walls)
    Object.assign(patch, {
      wall: p.wall,
      wallFinish: p.wallFinish,
      wallImage: undefined,
      ceiling: p.ceiling,
    })
  if (scope.floor) patch.oak = p.oak
  if (scope.light) Object.assign(patch, { light: p.light, warm: p.warm })
  if (scope.bath) {
    const stone = ['모던 호텔', '콰이어트 럭셔리', '모던 클래식'].includes(p.name)
    const cool = ['모노톤', '모던 그레이지'].includes(p.name)
    patch.bath = {
      ...(layout.style.bath ?? defaultBath()),
      wallColor: p.wall,
      floorColor: p.oak,
      groutColor: p.ceiling,
      wallTile: stone ? 'marble' : p.name === '미드센추리' ? 'subway' : 'porcelain',
      wallTileSize:
        stone || p.name === '하이엔드 미니멀'
          ? '600x1200'
          : p.name === '미드센추리'
            ? '300x600'
            : '600x600',
      floorTile: p.name === '미드센추리' ? 'terrazzo' : 'porcelain',
      hardware: stone ? 'gold' : cool ? 'black' : 'nickel',
      ledKelvin: p.warm >= 0.2 ? 3000 : 4000,
      wallImage: undefined,
      floorImage: undefined,
    }
  }
  const next = { ...layout, ...manualFinish(layout, patch, scope.bath ? ['wall', 'floor'] : []) }
  if (scope.bath && next.brief) {
    delete next.brief.wall
    delete next.brief.floor
    delete next.brief.wallRate
    delete next.brief.floorRate
  }
  if (scope.walls && next.brief) delete next.brief.paper
  return next
}

function rgb(color: string) {
  return [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
}
function distance(a: string, b: string) {
  const other = rgb(b)
  return Math.hypot(...rgb(a).map((v, i) => v - other[i]))
}
// Retain the room's large furniture colors, use current finishes to break ties.
export function matchPalette(layout: Layout, items: Item[], bathroom = false) {
  const bath = layout.style.bath ?? defaultBath()
  const wall = bathroom ? bath.wallColor : layout.style.wall
  const floor = bathroom ? bath.floorColor : layout.style.oak
  const summary = items.filter((f) => f.w * f.d >= 250000 && /^#[\da-f]{6}$/i.test(f.color))
  function cost(p: Palette) {
    const weight = summary.reduce((s, f) => s + f.w * f.d, 0) || 1
    return (
      summary.reduce(
        (s, f) =>
          s +
          (Math.min(...[p.wall, p.oak, p.accent].map((c) => distance(c, f.color))) * f.w * f.d) / weight,
        0,
      ) +
      distance(wall, p.wall) * 0.25 +
      distance(floor, p.oak) * 0.15
    )
  }
  return [...palettes].sort((a, b) => cost(a) - cost(b))[0]
}
// Shortest horizontal edge distance, including rotated furniture.
export function clearDistance(a: Rect, b: Rect) {
  if (intersects(a, b)) return 0
  function fromCorners(src: Rect, dst: Rect) {
    const t = (dst.a * Math.PI) / 180
    return Math.min(
      ...corners(src).map((p) => {
        const x = p.x - dst.x,
          y = p.y - dst.y
        return Math.hypot(
          Math.max(0, Math.abs(x * Math.cos(t) + y * Math.sin(t)) - dst.w / 2),
          Math.max(0, Math.abs(y * Math.cos(t) - x * Math.sin(t)) - dst.d / 2),
        )
      }),
    )
  }
  return Math.round(Math.min(fromCorners(a, b), fromCorners(b, a)))
}
export function studyRoom(house: House, layout: Layout, room: Room) {
  const items = layout.items.filter((f) => intersects(f, room))
  const floor = items.filter((f) => f.kind !== 'rug' && itemZ(f) === 0)
  const conflicts = items.flatMap((f) =>
    inspect(f, layout.items, house).issues.map((issue) => ({ id: f.id, name: f.name, issue })),
  )
  // Union of clipped, rotated footprints. Rugs and wall-mounted objects do not take floor space.
  const cols = Math.ceil(room.w / 50),
    rows = Math.ceil(room.d / 50)
  let occupied = 0
  const sample = (x: number, y: number, n: number, m: number) => ({
    x: room.x + ((x + 0.5) / n - 0.5) * room.w,
    y: room.y + ((y + 0.5) / m - 0.5) * room.d,
  })
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const pt = sample(x, y, cols, rows)
      if (floor.some((f) => inside(pt, f))) occupied++
    }
  const fraction = occupied / (cols * rows)
  // Connected areas for the editor's 320 mm footprint. Ignore tiny isolated slivers.
  const w = Math.ceil(room.w / 100),
    d = Math.ceil(room.d / 100)
  const open = new Set<number>()
  for (let y = 0; y < d; y++)
    for (let x = 0; x < w; x++) if (walkable(sample(x, y, w, d), house, items)) open.add(y * w + x)
  let regions = 0
  for (const cell of open) {
    const queue = [cell]
    open.delete(cell)
    for (const n of queue) {
      for (const next of [n - w, n + w, n % w ? n - 1 : -1, n % w < w - 1 ? n + 1 : -1])
        if (open.delete(next)) queue.push(next)
    }
    if ((queue.length * room.w * room.d) / (w * d) >= 100000) regions++
  }
  const tallest = [...floor].sort((a, b) => b.h - a.h)[0]
  const sofa = items.find((f) => f.kind === 'sofa' || f.kind === 'homeSofa')
  const table = items.find((f) => f.kind === 'table' || f.kind === 'homeLiftTable')
  const rug = items.find((f) => f.kind === 'rug')
  const lamps = items.filter((f) => hasLampLight(f.kind))
  const storage = items.find((f) =>
    ['closet', 'drawers', 'homeWardrobe1', 'homeWardrobe2', 'homeShelf'].includes(f.kind),
  )
  const seatingGap = sofa && table ? clearDistance(sofa, table) : undefined
  const bathroom = room.id === 'bath' || room.id === 'ensuite'
  const palette = matchPalette(layout, items, bathroom)
  const bath = layout.style.bath ?? defaultBath()
  const tones = [
    { name: bathroom ? '벽 타일' : '벽지', color: bathroom ? bath.wallColor : layout.style.wall },
    { name: bathroom ? '바닥 타일' : '마루', color: bathroom ? bath.floorColor : layout.style.oak },
    ...items
      .filter((f) => f.w * f.d >= 250000)
      .sort((a, b) => b.w * b.d - a.w * a.d)
      .slice(0, 3)
      .map(({ name, color }) => ({ name, color })),
  ]
  const tips = [
    [
      '동선과 비움',
      regions === 0
        ? '서 있을 공간이 좁아요. 가구 간격과 고정 설비를 점검하세요.'
        : regions > 1
          ? '이동 가능한 구역이 ' + regions + '곳으로 끊겨 보여요. 통로를 가로지르는 가구를 확인하세요.'
          : '이 방 안의 주요 이동 구역이 연결돼 있어요. 문 주변도 확인하세요.',
    ],
    [
      '가구 높이',
      sofa && table
        ? '소파 전체 높이 ' +
          sofa.h +
          ' mm · 테이블 ' +
          table.h +
          ' mm. 착석 높이와 팔 위치도 함께 확인하세요.'
        : tallest
          ? tallest.name +
            ' 높이 ' +
            tallest.h +
            ' mm. 창 앞에서 시야가 막히면 측면 시점에서 비교하세요.'
          : '가구를 추가하면 바닥에 놓인 가구의 높이를 비교할 수 있어요.',
    ],
    [
      '톤온톤',
      palette.name +
        ' 조합을 추천해요. ' +
        (items.length
          ? '넓은 가구의 색과 기존 마감에 가까운 팔레트예요.'
          : bathroom
            ? '두 욕실의 공통 타일 색을 기준으로 골랐어요.'
            : '현재 벽과 마루 색을 기준으로 골랐어요.'),
    ],
    [
      '영역 구분',
      rug && table
        ? intersects(rug, table)
          ? '러그와 테이블이 한 구역에 있어요. 러그는 바닥 점유율에서 뺐어요.'
          : '러그가 테이블과 떨어져 있어요. 두 구역으로 쓸지 비교하세요.'
        : rug
          ? '러그를 기준으로 가구의 앞선을 맞춰 보세요.'
          : '벽을 세우기 전에 러그나 빛이 통하는 파티션으로 구역을 나눠 보세요.',
    ],
    [
      '조명 레이어',
      lamps.length
        ? '보조등 ' + lamps.length + '개 · 천장 조명과 함께 켰을 때 눈부심을 확인하세요.'
        : '낮은 보조등을 한 곳에 두면 전체 밝기를 올리지 않고도 영역을 강조할 수 있어요.',
    ],
    [
      '수직 수납',
      storage
        ? storage.name +
          ' 위로 약 ' +
          Math.max(0, Math.round(house.config.height - storage.h - itemZ(storage))) +
          ' mm가 남아요. 문 열림과 설치 여유를 별도로 확인하세요.'
        : '하부가 열린 수납장과 벽 선반을 비교해 보세요.',
    ],
    [
      '다기능 가구',
      table?.kind === 'homeLiftTable'
        ? '1인칭에서 리프트업 상판을 열고 소파와의 간격을 확인하세요.'
        : '확장형 가구는 사용 중 가장 큰 치수로 동선을 확인하세요.',
    ],
    [
      '시선과 소재',
      table
        ? '상판 폭 ' + table.w + ' mm. 같은 폭이라도 하부가 열리면 바닥이 이어져 보여요.'
        : '창과 통로 사이에는 낮거나 투명한 가구를 고려해 보세요.',
    ],
    ['거울과 빛', '반대편 시점에서도 거울에 비칠 창과 수납장이 어떻게 보일지 확인하세요.'],
  ]
  return {
    items,
    conflicts,
    tips,
    palette,
    regions,
    fraction,
    tones,
    seatingGap,
    area: (room.w * room.d) / 1e6,
  }
}
