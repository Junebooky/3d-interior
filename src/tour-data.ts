import { build } from './architecture.ts'
import { walkable, walkableCamera } from './checks.ts'
import type { Project } from './project.ts'

export const zones = ['living', 'kitchen', 'master', 'west', 'east', 'bath', 'ensuite'] as const
export type Zone = (typeof zones)[number]
export const zoneNames: Record<Zone, string> = {
  living: '거실',
  kitchen: '주방',
  master: '안방',
  west: '침실 1',
  east: '침실 2',
  bath: '공용 욕실',
  ensuite: '부부 욕실',
}

type StationSpec = {
  dx: number
  dy: number
  yaw: number
  mirrorYaw?: boolean
  links: Zone[]
}

const STATIONS: Record<Zone, StationSpec> = {
  living: { dx: -700, dy: -1345, yaw: 169, mirrorYaw: true, links: ['kitchen', 'master', 'west', 'bath'] },
  kitchen: { dx: 370, dy: 1245, yaw: 7, mirrorYaw: true, links: ['living', 'bath', 'ensuite'] },
  master: { dx: 0, dy: 180, yaw: -90, mirrorYaw: true, links: ['living', 'ensuite'] },
  west: { dx: 0, dy: -140, yaw: 180, links: ['living', 'east'] },
  east: { dx: 0, dy: -140, yaw: 180, links: ['living', 'west'] },
  bath: { dx: 0, dy: 120, yaw: 0, links: ['living', 'kitchen'] },
  ensuite: { dx: -120, dy: 120, yaw: 0, links: ['master', 'kitchen'] },
}

export function shot(p: Project, id: Zone, height = 1600) {
  const l = p.layouts[p.active],
    h = build(p.config, p.doorWidths, p.mirrored, l.builtIns)
  const r = h.rooms.find((r) => r.id === id)!
  const spec = STATIONS[id]
  const dir = p.mirrored ? 1 : -1
  const x = r.x + dir * spec.dx,
    y = r.y + spec.dy
  // Screen yaw runs clockwise from plan north. Prefer furniture-free spots, fallback to room floor.
  const inRoom = (a: number, b: number) => Math.abs(a - r.x) < r.w / 2 && Math.abs(b - r.y) < r.d / 2
  const findEye = (check: (a: number, b: number) => boolean) => {
    for (let ring = 0; ring <= 25; ring++)
      for (let i = 0; i <= ring * 8; i++) {
        const theta = (2 * Math.PI * i) / (ring * 8 || 1),
          a = Math.round(x + ring * 100 * Math.cos(theta)),
          b = Math.round(y + ring * 100 * Math.sin(theta))
        if (inRoom(a, b) && check(a, b)) return { x: a, y: b }
      }
    return undefined
  }
  const eye =
    findEye((a, b) => walkable({ x: a, y: b }, h, l.items)) ??
    findEye((a, b) => walkableCamera({ x: a, y: b }, h))
  if (!eye || !Number.isFinite(height) || height < 400 || height >= h.config.height - 50)
    throw Error('카메라 위치나 높이를 확인해 주세요.')
  return {
    id,
    ...eye,
    height,
    yaw: spec.mirrorYaw ? spec.yaw * dir : spec.yaw,
    pitch: -9,
    fov: 74,
    links: [...spec.links],
  }
}

// Both shots and rooms share indirect lighting; changes anywhere in the scene affect revisions.
export function revision(p: Project) {
  const l = p.layouts[p.active]
  const items = l.items
    .map(({ kind, x, y, z = 0, w, d, h, a, color, material, model }) =>
      JSON.stringify([kind, x, y, z, w, d, h, a, color, material, model]),
    )
    .sort()
  const json = JSON.stringify(
    [p.planRevision, p.mirrored, p.config, p.doorWidths ?? {}, l.builtIns ?? {}, l.style, items],
    (_, v) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((k) => [k, v[k]]),
          )
        : v,
  )
  let a = 2166136261,
    b = 0x9e3779b9
  for (let i = 0; i < json.length; i++) {
    a = Math.imul(a ^ json.charCodeAt(i), 16777619)
    b = Math.imul(b ^ json.charCodeAt(i), 0x5bd1e995)
  }
  return '56-v1-' + (a >>> 0).toString(16) + '-' + (b >>> 0).toString(16)
}
