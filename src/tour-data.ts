import { build } from './architecture.ts'
import { walkable } from './checks.ts'
import type { Project } from './project.ts'

export const zones = ['living', 'kitchen'] as const
export type Zone = (typeof zones)[number]
export function shot(p: Project, id: Zone, height = 1600) {
  const l = p.layouts[p.active],
    h = build(p.config, p.doorWidths, p.mirrored, l.builtIns)
  const r = h.rooms.find((r) => r.id === id)!
  const living = id === 'living'
  const x = r.x + (p.mirrored ? 1 : -1) * (living ? -700 : 370),
    y = r.y + (living ? -1345 : 1245)
  // Screen yaw runs clockwise from plan north. Only valid floor positions are offered.
  const safe = (a: number, b: number) =>
    Math.abs(a - r.x) < r.w / 2 && Math.abs(b - r.y) < r.d / 2 && walkable({ x: a, y: b }, h, l.items)
  let eye: { x: number; y: number } | undefined
  for (let ring = 0; ring <= 25 && !eye; ring++)
    for (let i = 0; i <= ring * 8 && !eye; i++) {
      const theta = (2 * Math.PI * i) / (ring * 8 || 1),
        a = Math.round(x + ring * 100 * Math.cos(theta)),
        b = Math.round(y + ring * 100 * Math.sin(theta))
      if (safe(a, b)) eye = { x: a, y: b }
    }
  if (!eye || !Number.isFinite(height) || height < 400 || height >= h.config.height - 50)
    throw Error('카메라 위치나 높이를 확인해 주세요.')
  return {
    id,
    ...eye,
    height,
    yaw: (living ? 169 : -16) * (p.mirrored ? 1 : -1),
    pitch: -9,
    fov: 74,
    links: [living ? 'kitchen' : 'living'],
  }
}
// Both shots look into the same open-plan space. Changes anywhere in the scene
// may also affect reflections and indirect lighting. Ignore commerce/editor fields.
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
