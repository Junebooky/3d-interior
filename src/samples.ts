import type { House } from './architecture.ts'
import type { Layout, Style, TileSize, BathStyle } from './project.ts'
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

export const targets = ['paper', 'wall', 'floor'] as const
export type Target = (typeof targets)[number]
export const targetNames = { paper: '전체 벽지', wall: '욕실 벽', floor: '욕실 바닥' }
export type Sample = {
  id: string
  target: Target
  name: string
  sku: string
  url: string
  image: string
  color: string
  size: TileSize
  rate: string
}
export function validLink(url: string) {
  if (!url) return true
  try {
    const u = new URL(url)
    return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password
  } catch {
    return false
  }
}
export function validSample(v: Sample) {
  return (
    !!v &&
    typeof v === 'object' &&
    typeof v.id === 'string' &&
    /^[a-z0-9_-]{1,80}$/i.test(v.id) &&
    targets.includes(v.target) &&
    typeof v.name === 'string' &&
    !!v.name.trim() &&
    v.name.length <= 120 &&
    typeof v.sku === 'string' &&
    v.sku.length <= 80 &&
    typeof v.url === 'string' &&
    v.url.length <= 1500 &&
    validLink(v.url) &&
    typeof v.image === 'string' &&
    (!v.image || validPhoto(v.image)) &&
    typeof v.color === 'string' &&
    /^#[a-f0-9]{6}$/i.test(v.color) &&
    ['300x300', '300x600', '600x600', '600x1200'].includes(v.size) &&
    typeof v.rate === 'string' &&
    /^\d{0,9}$/.test(v.rate)
  )
}
export function validPhoto(v: string) {
  return (
    typeof v === 'string' &&
    v.length < 1000000 &&
    /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(v)
  )
}
export function installSample(l: Layout, h: House, v: Sample, defaults: BathStyle): Partial<Layout> {
  const k = v.target
  const brief = { ...l.brief, [k]: [v.name, v.sku].filter(Boolean).join(' · ') }
  const style = { ...l.style }
  if (k === 'paper') {
    Object.assign(style, unify(h, style))
    style.wall = v.color
    style.wallFinish = v.image ? 'custom' : 'silk'
    style.wallImage = v.image || undefined
  } else {
    brief[`${k}Rate`] = v.rate
    style.bath = {
      ...(style.bath ?? defaults),
      [`${k}Image`]: v.image || undefined,
      [`${k}Tile`]: 'porcelain',
      [`${k}TileSize`]: v.size,
      [`${k}Color`]: v.color,
    }
  }
  return { style, brief, assigned: { ...l.assigned, [k]: v.id } }
}
// Detach only the edited surface. Grout, light and hardware changes retain product selections.
export function manualFinish(l: Layout, patch: Partial<Style>, reset: Target[] = []): Partial<Layout> {
  const style = { ...l.style, ...patch }
  const assigned = { ...l.assigned },
    brief = { ...l.brief }
  const changed = new Set(reset)
  if ('wall' in patch || 'wallFinish' in patch || 'wallImage' in patch) changed.add('paper')
  if (patch.bath)
    for (const k of ['wall', 'floor'] as const) {
      const b = patch.bath,
        old = l.style.bath
      if (
        old &&
        (b[`${k}Color`] !== old[`${k}Color`] ||
          b[`${k}Tile`] !== old[`${k}Tile`] ||
          b[`${k}TileSize`] !== old[`${k}TileSize`])
      )
        changed.add(k)
    }
  for (const k of changed) {
    if (!assigned[k]) continue
    delete assigned[k]
    delete brief[k]
    if (k === 'paper') {
      if (!('wallImage' in patch)) {
        style.wallImage = undefined
        if (style.wallFinish === 'custom') style.wallFinish = 'silk'
      }
    } else {
      delete brief[`${k}Rate`]
      if (style.bath) style.bath = { ...style.bath, [`${k}Image`]: undefined }
    }
  }
  return { style, assigned, brief }
}
