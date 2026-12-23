import { build, type Point, type House } from './architecture.ts'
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
  living: {
    dx: -700,
    dy: -1345,
    yaw: 169,
    mirrorYaw: true,
    links: ['kitchen', 'master', 'west', 'bath'],
  },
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

// Keep the seven legacy IDs and camera JSON unchanged. Additional stations
// have independent storage/render keys and never overwrite the room default.
export const extraStations = [
  'living-window',
  'living-entry',
  'kitchen-counter',
  'master-window',
] as const
type Wing = 'living' | 'kitchen' | 'master' | 'west' | 'east'
type Side = `${Wing}-${'left' | 'right'}`
type Pin = `${Zone}-pin-${number}`
export type StationId = Zone | (typeof extraStations)[number] | Side | Pin
const wings: Wing[] = ['living', 'kitchen', 'master', 'west', 'east']
export const sideStations: Side[] = wings.flatMap((room) => [`${room}-left`, `${room}-right`] as Side[])
export const stationIds: readonly StationId[] = [...zones, ...extraStations, ...sideStations]
const extras: Record<
  (typeof extraStations)[number],
  { room: Zone; label: string; dx: number; dy: number }
> = {
  'living-window': { room: 'living', label: '창가', dx: 0, dy: 0.32 },
  'living-entry': { room: 'living', label: '복도 쪽', dx: -0.32, dy: -0.32 },
  'kitchen-counter': { room: 'kitchen', label: '조리대 쪽', dx: 0.22, dy: -0.3 },
  'master-window': { room: 'master', label: '창가', dx: 0, dy: 0.31 },
}
export function isStation(id: string): id is StationId {
  return (
    typeof id === 'string' &&
    ((stationIds as readonly string[]).includes(id) ||
      /^(living|kitchen|master|west|east|bath|ensuite)-pin-([1-9]|1[0-9]|2[0-4])$/.test(id))
  )
}
export function stationIdsFor(p: Project): StationId[] {
  const ids = (p.layouts[p.active].vrPins ?? [])
    .map((v, i) => v.room + '-pin-' + (i + 1))
    .filter(isStation)
  return [...stationIds, ...ids]
}
export function stationRoom(id: StationId): Zone {
  return id.split('-')[0] as Zone
}
export function stationLabel(id: StationId) {
  if (id.includes('-pin-')) return '내 시점 ' + id.split('-')[2]
  if (id.endsWith('-left')) return '왼쪽 끝'
  if (id.endsWith('-right')) return '오른쪽 끝'
  return id in extras ? extras[id as keyof typeof extras].label : '기본 시점'
}
export function stationName(id: StationId) {
  return zoneNames[stationRoom(id)] + (id.includes('-') ? ' · ' + stationLabel(id) : '')
}
export function canPlaceEye(
  pt: Point,
  room: Zone,
  h: House,
  items: Project['layouts'][number]['items'],
) {
  const r = h.rooms.find((r) => r.id === room)
  return (
    !!r &&
    Math.abs(pt.x - r.x) <= r.w / 2 - 160 &&
    Math.abs(pt.y - r.y) <= r.d / 2 - 160 &&
    walkable(pt, h, items)
  )
}
export type TourCamera = Omit<ReturnType<typeof shot>, 'id' | 'links'> & {
  id: StationId
  links: StationId[]
}
export function tourStations(p: Project, height = 1600): TourCamera[] {
  const l = p.layouts[p.active],
    h = build(p.config, p.doorWidths, p.mirrored, l.builtIns)
  const primary: TourCamera[] = zones.flatMap((id) => {
    try {
      return [shot(p, id, height)]
    } catch {
      return []
    }
  })
  const result = [...primary]
  for (const id of [...extraStations, ...sideStations]) {
    const side = sideStations.includes(id as Side)
    const spec = side
      ? { room: stationRoom(id), dx: id.endsWith('-left') ? -0.39 : 0.39, dy: 0 }
      : extras[id as keyof typeof extras]
    const base = primary.find((c) => c.id === spec.room),
      r = h.rooms.find((r) => r.id === spec.room)
    if (!base || !r) continue
    const desired = { x: r.x + (side || p.mirrored ? 1 : -1) * spec.dx * r.w, y: r.y + spec.dy * r.d }
    const candidates: { x: number; y: number }[] = []
    for (let x = Math.ceil((r.x - r.w / 2 + 220) / 100) * 100; x <= r.x + r.w / 2 - 220; x += 100)
      for (let y = Math.ceil((r.y - r.d / 2 + 220) / 100) * 100; y <= r.y + r.d / 2 - 220; y += 100)
        candidates.push({ x, y })
    const eye = candidates
      .sort(
        (a, b) =>
          Math.hypot(a.x - desired.x, a.y - desired.y) - Math.hypot(b.x - desired.x, b.y - desired.y),
      )
      .find(
        (pt) =>
          (!side || (pt.x - r.x) * Math.sign(spec.dx) >= r.w * 0.18) &&
          result
            .filter((c) => stationRoom(c.id) === spec.room)
            .every((c) => Math.hypot(c.x - pt.x, c.y - pt.y) >= 850) &&
          walkable(pt, h, l.items),
      )
    if (!eye) continue
    result.push({
      ...base,
      ...eye,
      id,
      yaw: (Math.atan2(r.x - eye.x, eye.y - r.y) * 180) / Math.PI,
      links: [spec.room],
    })
  }
  for (const [i, pt] of (l.vrPins ?? []).entries()) {
    const id = pt.room + '-pin-' + (i + 1)
    if (!isStation(id)) continue
    const room = stationRoom(id),
      base = primary.find((v) => v.id === room),
      r = h.rooms.find((v) => v.id === room)
    if (!base || !r || !canPlaceEye(pt, room, h, l.items)) continue
    result.push({
      ...base,
      id,
      x: pt.x,
      y: pt.y,
      yaw: (Math.atan2(r.x - pt.x, pt.y - r.y) * 180) / Math.PI,
      links: [room],
    })
  }
  return result.map((c) => ({
    ...c,
    links: [
      ...new Set([
        ...c.links,
        ...result
          .filter((v) => v.id !== c.id && stationRoom(v.id) === stationRoom(c.id))
          .map((v) => v.id),
      ]),
    ].filter((id) => result.some((v) => v.id === id)),
  }))
}
export function tourShot(p: Project, id: StationId, height = 1600): TourCamera {
  const cam = tourStations(p, height).find((c) => c.id === id)
  if (!cam) throw Error('이 촬영 지점에 안전한 공간이 없어요.')
  return cam
}
export function comparableViews(a: TourCamera, b: TourCamera) {
  return a.id === b.id && Math.hypot(a.x - b.x, a.y - b.y) <= 50 && Math.abs(a.height - b.height) <= 50
}

// Both shots and rooms share indirect lighting; changes anywhere in the scene affect revisions.
export function revision(p: Project) {
  const l = p.layouts[p.active]
  const items = l.items
    .map(({ kind, x, y, z = 0, w, d, h, a, color, material, model, flipped }) =>
      JSON.stringify([kind, x, y, z, w, d, h, a, color, material, model, ...(flipped ? [true] : [])]),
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
