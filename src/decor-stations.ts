import type { House } from './architecture.ts'
import { roomAt } from './map-data.ts'
import type { Item, Project } from './project.ts'
import { tourStations, zones, type StationId } from './tour-data.ts'

export function formatRemaining(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec) || sec <= 0) return ''
  const s = Math.round(sec)
  if (s < 60) return `약 ${s}초 남음`
  const m = Math.floor(s / 60)
  const r = s % 60
  return r > 0 ? `약 ${m}분 ${r}초 남음` : `약 ${m}분 남음`
}

export function decorStationsFor(house: House, project: Project, item: Item): StationId[] {
  const location = roomAt(house, item)?.id
  const direct = zones.find((z) => z === location)
  if (direct) return [direct]
  const available = new Set(tourStations(project, 1600).map((c) => c.id))
  if (location === 'balcony') return ['east']
  if (location === 'entry' || location === 'hall' || location === 'storage') {
    const targets: StationId[] = []
    if (available.has('living-entry')) targets.push('living-entry')
    targets.push('living')
    return targets
  }
  if (location === 'dress' || location === 'closet') return ['master']
  if (location === 'pantry' || location === 'utility' || location === 'utilityNorth' || location === 'niche') {
    return ['kitchen']
  }
  return ['living']
}
