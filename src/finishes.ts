import type { House } from './architecture.ts'
import { defaultBath, type Style, type BathStyle } from './project.ts'
export function bathBounds(h: House, r: House['rooms'][number]) {
  // Determine interior clear wall faces from adjacent structural walls
  const walls = h.parts.filter(
    (p) =>
      p.role === 'wall' && p.mat === 'wall' && Math.abs(p.x - r.x) < r.w && Math.abs(p.y - r.y) < r.d,
  )
  let x0 = r.x - r.w / 2 + h.config.inside / 2
  let x1 = r.x + r.w / 2 - h.config.inside / 2
  let y0 = r.y - r.d / 2 + h.config.inside / 2
  let y1 = r.y + r.d / 2 - h.config.inside / 2
  for (const p of walls) {
    if (p.w < p.d) {
      if (Math.abs(p.x - (r.x - r.w / 2)) < 40) x0 = Math.max(x0, p.x + p.w / 2)
      if (Math.abs(p.x - (r.x + r.w / 2)) < 40) x1 = Math.min(x1, p.x - p.w / 2)
    } else {
      if (Math.abs(p.y - (r.y - r.d / 2)) < 40) y0 = Math.max(y0, p.y + p.d / 2)
      if (Math.abs(p.y - (r.y + r.d / 2)) < 40) y1 = Math.min(y1, p.y - p.d / 2)
    }
  }

  return { x0, x1, y0, y1 }
}
export function quantities(h: House) {
  return h.rooms
    .filter((r) => r.id === 'bath' || r.id === 'ensuite')
    .map((r) => {
      const { x0, x1, y0, y1 } = bathBounds(h, r)
      const w = x1 - x0,
        d = y1 - y0
      const door = h.doors.find((v) => v.id.startsWith(r.id))?.r ?? 0
      return {
        name: r.name,
        w,
        d,
        floor: (w * d) / 1e6,
        wall: (2 * (w + d) * h.config.height - door * h.config.doorTop) / 1e6,
      }
    })
}
export function unify(h: House, s: Style): Partial<Style> {
  const surfaces = { ...s.surfaces },
    overrides = { ...s.overrides }
  for (const p of h.parts) {
    if (p.role !== 'wall' || p.mat !== 'wall' || p.id === 'suite-w.segment1' || surfaces[p.id]?.tile)
      continue
    delete surfaces[p.id]
    delete overrides[p.id]
  }
  return { surfaces, overrides }
}
export const combinations: [string, BathStyle][] = [
  ['웜 스톤', defaultBath()],
  [
    '쿨 그레이',
    {
      ...defaultBath(),
      wallColor: '#d8dce0',
      floorColor: '#90969b',
      groutColor: '#b3b8bd',
      hardware: 'chrome',
    },
  ],
  [
    '화이트 마블',
    {
      ...defaultBath(),
      wallTile: 'marble',
      wallTileSize: '600x1200',
      wallColor: '#f6f5f2',
      floorColor: '#b9b6b4',
      hardware: 'gold',
    },
  ],
  [
    '샌드 테라조',
    {
      ...defaultBath(),
      floorTile: 'terrazzo',
      floorTileSize: '600x600',
      wallColor: '#ede0cb',
      floorColor: '#d8c8b2',
      hardware: 'black',
    },
  ],
  [
    '세이지',
    {
      ...defaultBath(),
      wallTile: 'subway',
      wallColor: '#b6c5b6',
      floorColor: '#ede9dd',
      groutColor: '#faf7ee',
      hardware: 'gold',
    },
  ],
  [
    '차콜',
    {
      ...defaultBath(),
      wallColor: '#616469',
      floorColor: '#42454a',
      groutColor: '#515354',
      hardware: 'black',
    },
  ],
  [
    '소프트 블루',
    {
      ...defaultBath(),
      wallTile: 'mosaic',
      wallColor: '#b5c9d7',
      floorColor: '#dae0df',
      groutColor: '#f4f7f6',
      hardware: 'chrome',
    },
  ],
  [
    '크림 베이지',
    {
      ...defaultBath(),
      wallColor: '#f5ecd8',
      wallTileSize: '300x600',
      floorColor: '#c2ac91',
      groutColor: '#e3d5c3',
      hardware: 'gold',
    },
  ],
]
